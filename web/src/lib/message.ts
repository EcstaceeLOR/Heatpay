import { formatUnits } from "viem";
import { askChutes } from "./chutes.ts";
import { getCity, type CityId } from "./cities.ts";

/** The message a worker reads: what is coming, when, and how much they were paid. */
export type Language = "en" | "fr" | "ha";

/** The AI does not write Hausa: in most samples it got the main verb wrong. */
export type AiLanguage = Exclude<Language, "ha">;

export type MessageFacts = {
  /** Null for a made-up town. */
  city: CityId | null;
  /** First and last day to stay home, in days since 1970. */
  firstDay: number;
  lastDay: number;
  /** Paid to this worker, in the token's smallest unit (6 decimals). */
  amount: bigint;
};

export type WorkerMessage = { text: string; writtenBy: "ai" | "template" };

/** The AI leaves these gaps and our code fills them, so it can never get a fact wrong. */
const GAPS = ["{amount}", "{place}", "{days}"] as const;
const MAX_LENGTH = 320;

type Wording = {
  name: string;
  example: Record<(typeof GAPS)[number], string>;
  /** The message must say each of these things. */
  mustSay: RegExp[];
  /** Dates, amounts and counts belong in the gaps. "Do not" could turn the advice around. */
  mustNotSay: RegExp;
  /** A small word before a gap that already starts with one, as in "to in Tunis". */
  doubled: RegExp;
};

const WORDINGS: Record<AiLanguage, Wording> = {
  en: {
    name: "English",
    example: { "{amount}": "25 test dollars", "{place}": "in Accra", "{days}": "from Monday 3 May to Wednesday 5 May" },
    mustSay: [/\b(paid|sent|received)\b/i, /\b(heat|hot)\b/i, /\bstay (at )?home\b/i],
    mustNotSay: /\b(not|never|no|don't|cannot|can't|without|unless|if|one|two|three|four|five|six|seven|ten|twice|double|hundred|thousand|today|tomorrow|tonight|week|month|(mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|may|june|july|august|september|october|november|december|dollars?|euros?|cents?|tao|crypto)\b/i,
    doubled: /\b(to|in|at|near|of|for|from|on|during|until|between|starting) *\{(place|days)\}/i,
  },
  fr: {
    name: "French",
    example: { "{amount}": "25 dollars de test", "{place}": "à Accra", "{days}": "du lundi 3 mai au mercredi 5 mai" },
    mustSay: [/(reçu|payé|versé|envoyé)/i, /(chaleur|chaud)/i, /(chez vous|à la maison)/i],
    mustNotSay: /(?<!\p{L})(ne|n'|pas|jamais|aucune?|sans|sauf|si|deux|trois|quatre|cinq|six|sept|dix|cent|mille|double|aujourd'hui|demain|semaine|mois|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|dollars?|euros?|centimes?|tao|crypto)(?!\p{L})/iu,
    doubled: /(?<!\p{L})(à|au|en|dans|sur|vers|de|du|le|les|pour|pendant|depuis|entre|dès) *\{(place|days)\}/iu,
  },
};

type Grammar = {
  locale: string;
  /** The fixed message, used whenever there is no wording from the AI that passed every check. */
  template: string;
  money: (figure: string, single: boolean) => string;
  /** Such as "in Tunis". */
  place: (town: string) => string;
  /** Towns with their own name, or their own form of `place`, in this language. */
  places: Partial<Record<CityId, string>>;
  day: (weekday: string, day: string, month: string) => string;
  range: (from: string, to: string) => string;
};

const GRAMMARS: Record<Language, Grammar> = {
  en: {
    locale: "en-GB",
    template: "You have been paid {amount}. The money is in your wallet. Unusual heat is coming {place} {days}. Please stay home on those days.",
    money: (figure, single) => `${figure} test ${single ? "dollar" : "dollars"}`,
    place: (town) => `in ${town}`,
    places: {},
    day: (weekday, day, month) => `${weekday} ${day} ${month}`,
    range: (from, to) => `from ${from} to ${to}`,
  },
  fr: {
    locale: "fr-FR",
    template: "Vous avez reçu {amount}. L'argent est dans votre portefeuille. Une chaleur inhabituelle arrive {place} {days}. Restez chez vous ces jours-là, s'il vous plaît.",
    money: (figure, single) => `${figure} ${single ? "dollar" : "dollars"} de test`,
    place: (town) => `à ${town}`,
    places: { cairo: "au Caire", athens: "à Athènes", baghdad: "à Bagdad" },
    day: (weekday, day, month) => `${weekday} ${day === "1" ? "1er" : day} ${month}`,
    range: (from, to) => `du ${from} au ${to}`,
  },
  ha: {
    locale: "ha-NG",
    template: "An biya ku {amount}. Kuɗin suna cikin walat ɗinku. Zafi fiye da yadda aka saba zai zo {place} {days}. Don Allah ku zauna a gida a waɗannan ranakun.",
    money: (figure) => `dala ${figure} ta gwaji`,
    place: (town) => `a ${town}`,
    places: { sokoto: "a Sakkwato", niamey: "a Yamai", ouagadougou: "a Wagadugu", cairo: "a Alkahira", baghdad: "a Bagadaza" },
    day: (weekday, day, month) => `${weekday} ${day} ga ${month}`,
    range: (from, to) => `daga ${from} zuwa ${to}`,
  },
};

export const localeOf = (language: Language) => GRAMMARS[language].locale;

/** Write the message, falling back to the fixed one. Never fails, so a worker always has something to read. */
export async function writeMessage(language: AiLanguage, facts: MessageFacts, tools: { chutesKey: string; timeoutMs?: number; fetch?: typeof fetch }): Promise<WorkerMessage> {
  try {
    return completeMessage(language, facts, await draftMessage(language, tools));
  } catch {
    return completeMessage(language, facts, null);
  }
}

/** Fill our facts into a checked draft, or into the fixed message when there is none. */
export function completeMessage(language: Language, facts: MessageFacts, draft: string | null): WorkerMessage {
  return draft === null
    ? { text: fixedMessage(language, facts), writtenBy: "template" }
    : { text: fill(draft, language, facts), writtenBy: "ai" };
}

export function fixedMessage(language: Language, facts: MessageFacts): string {
  return fill(GRAMMARS[language].template, language, facts);
}

/** Ask the AI for the wording, with gaps for the facts. Fails unless the draft passes every check. */
export async function draftMessage(language: AiLanguage, { chutesKey, timeoutMs = 30_000, fetch }: { chutesKey: string; timeoutMs?: number; fetch?: typeof globalThis.fetch }): Promise<string> {
  const { name, example } = WORDINGS[language];
  const gaps = GAPS.map((gap) => `${gap} becomes for example "${example[gap]}"`).join("\n");
  const reply = await askChutes(
    [{
      role: "user",
      content: `Write a short, warm phone message in ${name} to an outdoor worker. Many readers find reading hard, so use simple words and three or four short sentences.
Say only these things: they have been paid {amount} and it is in their wallet; unusual heat is coming {place} {days}; they should please stay home on those days.
Write each of the three gaps exactly once, with its curly brackets, exactly as shown. Our software fills them in:
${gaps}
The gaps already include words like "${example["{place}"].split(" ")[0]}" and "${example["{days}"].split(" ")[0]}", so never put such a word before them.
Do not write any other number, date, place, currency or name. Do not add health advice, promises, greetings by name, emoji or links. Avoid negative words such as "not".
Reply with the message only, on one line.`,
    }],
    { key: chutesKey, maxTokens: 300, temperature: 0.3, timeoutMs, fetch },
  );
  const draft = reply.replace(/^["“«\s]+|["”»\s]+$/gu, "").replace(/’/g, "'");
  const problem = checkDraft(draft, language);
  if (problem) throw new Error(`The draft was refused: ${problem}.`);
  return draft;
}

/** What is wrong with a draft, or null if it is safe to fill in and show. */
export function checkDraft(draft: string, language: AiLanguage): string | null {
  const { mustSay, mustNotSay, doubled } = WORDINGS[language];
  if (draft.length > MAX_LENGTH) return "it is too long";
  for (const gap of GAPS) {
    if (draft.split(gap).length !== 2) return `it does not use ${gap} exactly once`;
  }
  if (doubled.test(draft)) return "it has an extra word before a gap";
  const words = GAPS.reduce((text, gap) => text.replace(gap, " "), draft);
  if (!/^[\p{L}\p{M} .,;:!'()-]+$/u.test(words)) return "it has a number, symbol or link of its own";
  const forbidden = mustNotSay.exec(words)?.[0];
  if (forbidden) return `it says "${forbidden}"`;
  if (!mustSay.every((pattern) => pattern.test(words))) return "it leaves something out";
  return null;
}

function fill(draft: string, language: Language, { city, firstDay, lastDay, amount }: MessageFacts): string {
  const values = { place: placeName(city, language), days: GRAMMARS[language].range(longDay(firstDay, language), longDay(lastDay, language)) };
  return draft
    .replace("{amount}", moneyText(amount, language))
    .replace(/\{(place|days)\}/g, (_, gap: keyof typeof values) => values[gap])
    .replace(/(^|[.!] +)(\p{Ll})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());
}

/** Such as "10 test dollars". */
export function moneyText(amount: bigint, language: Language): string {
  const money = Number(formatUnits(amount, 6));
  const figure = money.toLocaleString(localeOf(language), { maximumFractionDigits: 2 });
  return GRAMMARS[language].money(figure, new Intl.PluralRules(language).select(money) === "one");
}

/** Such as "in Tunis", or "au Caire". */
export function placeName(city: CityId | null, language: Language): string {
  const { place, places } = GRAMMARS[language];
  return (city && places[city]) ?? place(city ? getCity(city).name : "Test Town");
}

/** One part of a date, such as "Friday" or "January". */
export function dayPart(day: number, part: "weekday" | "day" | "month", language: Language): string {
  const text = new Intl.DateTimeFormat(localeOf(language), { [part]: part === "day" ? "numeric" : "long", timeZone: "UTC" }).format(day * 86_400_000);
  return text.replace("Jumma\u02bca", "Juma'a"); // the everyday spelling, and an apostrophe every font has
}

/** Such as "Friday 1 January", or "vendredi 1er janvier". */
function longDay(day: number, language: Language): string {
  return GRAMMARS[language].day(dayPart(day, "weekday", language), dayPart(day, "day", language), dayPart(day, "month", language));
}
