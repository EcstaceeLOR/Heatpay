import { describe, expect, it, vi } from "vitest";
import { cityIds } from "./cities";
import { checkDraft, dayPart, fixedMessage, writeMessage, type AiLanguage, type MessageFacts } from "./message";

const day = (iso: string) => Date.parse(iso) / 86_400_000;
const facts: MessageFacts = { city: "beitbridge", firstDay: day("2026-12-30"), lastDay: day("2027-01-01"), amount: 10_000_000n };

const GOOD = {
  en: "Good news, {amount} have been sent to your wallet. Strong heat is coming {place} {days}. Please stay home on those days.",
  fr: "Bonne nouvelle, {amount} ont été versés dans votre portefeuille. Une forte chaleur arrive {place} {days}. Merci de rester chez vous.",
};

const reply = (content: unknown, status = 200) => vi.fn(async () => Response.json({ choices: [{ message: { content } }] }, { status }));
const write = (fetch: unknown, language: AiLanguage = "en", timeoutMs?: number) => writeMessage(language, facts, { chutesKey: "key", timeoutMs, fetch: fetch as typeof globalThis.fetch });
const fallback = (language: AiLanguage = "en") => ({ text: fixedMessage(language, facts), writtenBy: "template" });

describe("writeMessage", () => {
  it("fills our facts into the AI's English", async () => {
    expect(await write(reply(GOOD.en))).toEqual({
      text: "Good news, 10 test dollars have been sent to your wallet. Strong heat is coming in Beitbridge from Wednesday 30 December to Friday 1 January. Please stay home on those days.",
      writtenBy: "ai",
    });
  });

  it("fills our facts into the AI's French", async () => {
    expect(await write(reply(GOOD.fr), "fr")).toEqual({
      text: "Bonne nouvelle, 10 dollars de test ont été versés dans votre portefeuille. Une forte chaleur arrive à Beitbridge du mercredi 30 décembre au vendredi 1er janvier. Merci de rester chez vous.",
      writtenBy: "ai",
    });
  });

  it("starts a sentence with a capital when a gap comes first", async () => {
    const { text } = await write(reply("{days} unusual heat is coming {place}. You were paid {amount}. Please stay home."));
    expect(text).toMatch(/^From Wednesday 30 December to Friday 1 January unusual heat/);
  });

  it("never tells the AI the real amount, town or dates", async () => {
    const fetch = reply(GOOD.en);
    await write(fetch);
    const sent = JSON.stringify(fetch.mock.calls);
    for (const secret of ["Beitbridge", "December", "10 test"]) expect(sent).not.toContain(secret);
  });

  it.each([
    ["a wrong amount beside ours", GOOD.en.replace("{amount}", "50 dollars, or {amount},")],
    ["a wrong amount instead of ours", GOOD.en.replace("{amount}", "50 test dollars")],
    ["an amount in words", GOOD.en.replace("{amount}", "{amount}, twice as much,")],
    ["a currency sign", GOOD.en.replace("{amount}", "${amount}")],
  ])("uses the fixed message for %s", async (_, draft) => {
    expect(await write(reply(draft))).toEqual(fallback());
  });

  it("uses the fixed message when Chutes is out of credit, down or unreadable", async () => {
    expect(await write(reply(GOOD.en, 402))).toEqual(fallback());
    expect(await write(vi.fn().mockRejectedValue(new Error("no network")))).toEqual(fallback());
    expect(await write(reply(null))).toEqual(fallback());
    expect(await write(vi.fn(async () => new Response("<html>")), "fr")).toEqual(fallback("fr"));
  });

  it("uses the fixed message when Chutes is too slow", async () => {
    const never = (_: unknown, init: RequestInit) => new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason)));
    expect(await write(never, "en", 20)).toEqual(fallback());
  });
});

describe("checkDraft", () => {
  it("accepts good drafts", () => {
    expect(checkDraft(GOOD.en, "en")).toBeNull();
    expect(checkDraft(GOOD.fr, "fr")).toBeNull();
    expect(checkDraft(GOOD.en.replace("Strong heat is coming", "It will be very hot"), "en")).toBeNull();
  });

  it.each<[string, AiLanguage, string]>([
    ["turned-around advice", "en", GOOD.en.replace("Please stay", "You do not have to stay")],
    ["turned-around advice in French", "fr", GOOD.fr.replace("Merci de rester", "Il ne faut pas rester")],
    ["a day of its own", "en", GOOD.en.replace("Strong heat", "On Tuesday strong heat")],
    ["a day of its own in French", "fr", GOOD.fr.replace("Une forte", "Mardi, une forte")],
    ["a link", "en", `${GOOD.en} See http://pay.example/claim`],
    ["an emoji", "en", `${GOOD.en} ☀`],
    ["a second line", "en", `${GOOD.en}\nCall us`],
    ["a repeated gap", "en", `${GOOD.en} {amount}`],
    ["no advice to stay home", "en", GOOD.en.replace("Please stay home on those days.", "")],
    ["no mention of heat", "fr", GOOD.fr.replace("Une forte chaleur", "Un orage")],
    ["\"to in Tunis\"", "en", GOOD.en.replace("{place}", "to {place}")],
    ["\"from from Monday\"", "en", GOOD.en.replace("{days}", "from {days}")],
    ["\"à à Tunis\"", "fr", GOOD.fr.replace("{place}", "à {place}")],
    ["\"dollars dollars\"", "en", GOOD.en.replace("{amount}", "{amount} dollars")],
    ["the wrong language", "fr", GOOD.en],
    ["too many words", "en", GOOD.en + " Take care of yourself.".repeat(12)],
  ])("refuses %s", (_, language, draft) => {
    expect(checkDraft(draft, language)).not.toBeNull();
  });

  it("does not mistake part of a longer French word for a forbidden one", () => {
    expect(checkDraft(GOOD.fr.replace("Merci", "Votre santé compte, merci"), "fr")).toBeNull();
  });
});

describe("fixedMessage", () => {
  it("says everything in every language", () => {
    expect(fixedMessage("en", facts)).toBe("You have been paid 10 test dollars. The money is in your wallet. Unusual heat is coming in Beitbridge from Wednesday 30 December to Friday 1 January. Please stay home on those days.");
    expect(fixedMessage("fr", facts)).toBe("Vous avez reçu 10 dollars de test. L'argent est dans votre portefeuille. Une chaleur inhabituelle arrive à Beitbridge du mercredi 30 décembre au vendredi 1er janvier. Restez chez vous ces jours-là, s'il vous plaît.");
    expect(fixedMessage("ha", { ...facts, city: "sokoto" })).toBe("An biya ku dala 10 ta gwaji. Kuɗin suna cikin walat ɗinku. Zafi fiye da yadda aka saba zai zo a Sakkwato daga Laraba 30 ga Disamba zuwa Juma'a 1 ga Janairu. Don Allah ku zauna a gida a waɗannan ranakun.");
  });

  it("names every day and month in Hausa, not English", () => {
    const names = Array.from({ length: 365 }, (_, i) => `${dayPart(day("2027-01-01") + i, "weekday", "ha")} ${dayPart(day("2027-01-01") + i, "month", "ha")}`).join(" ");
    expect(names).toMatch(/Lahadi.*Alhamis/);
    expect(names).not.toMatch(/day|January|August|December/);
  });

  it("leaves no gap open for any town, and uses French town names", () => {
    for (const city of cityIds) {
      for (const language of ["en", "fr", "ha"] as const) expect(fixedMessage(language, { ...facts, city })).not.toMatch(/[{}]|undefined/);
    }
    expect(fixedMessage("fr", { ...facts, city: "cairo" })).toContain("arrive au Caire du");
  });

  it("writes single and part amounts properly", () => {
    expect(fixedMessage("en", { ...facts, amount: 1_000_000n })).toContain("paid 1 test dollar.");
    expect(fixedMessage("en", { ...facts, amount: 1_234_500_000n })).toContain("paid 1,234.5 test dollars.");
    expect(fixedMessage("fr", { ...facts, amount: 12_500_000n })).toContain("reçu 12,5 dollars de test.");
  });
});
