import type { CityId } from "./cities.ts";
import type { Language } from "./message.ts";
import type { WorkerState } from "./workerView.ts";

/** Only languages a speaker has checked are shown to workers. Add "fr" once the French is checked. */
const CHECKED: Language[] = ["en"];
const FRENCH_TOWNS: (CityId | null)[] = ["tunis", "niamey", "ouagadougou"];

export function availableLanguages(): Language[] {
  return process.env.NODE_ENV === "production" ? CHECKED : ["en", "fr"];
}

/** The language asked for, else the town's own, else English. */
export function chooseLanguage(asked: unknown, city: CityId | null, available = availableLanguages()): Language {
  const wanted = available.find((language) => language === asked);
  if (wanted) return wanted;
  return FRENCH_TOWNS.includes(city) && available.includes("fr") ? "fr" : "en";
}

type Facts = { money: string; place: string };
type Text = {
  name: string;
  locale: string;
  /** Every state but "paid", whose heading is the amount and whose text is the worker's message. */
  states: Record<Exclude<WorkerState, "paid">, { title: string; body: (facts: Facts) => string }>;
  stayHome: string;
  today: string;
  listen: string;
  stop: string;
  proof: string;
  proofBody: string;
  proofWait: string;
  proofMissing: string;
  test: string;
};

export const workerText: Record<Language, Text> = {
  en: {
    name: "English",
    locale: "en-GB",
    states: {
      held: { title: "Your money is waiting", body: () => "We could not put your money in your wallet. It is kept for you. Please ask the organisation that signed you up." },
      onTheWay: { title: "Your money is on its way", body: ({ money }) => `${money} will reach your wallet soon. You do not need to do anything.` },
      past: { title: "The hot days are over", body: ({ money, place }) => `You were paid ${money}. If the forecast shows three more days of unusual heat ${place}, you will be paid again while the fund has money.` },
      ready: { title: "You are on the list", body: ({ money, place }) => `There is no payment today. If the forecast shows three days of unusual heat ${place}, ${money} will go to your wallet. You do not need to do anything.` },
      notStarted: { title: "This fund has not started", body: () => "You are on the list, but there is no money in the fund yet." },
      ended: { title: "This fund has ended", body: () => "No more payments will come from it." },
    },
    stayHome: "Stay home",
    today: "Today",
    listen: "Listen to this message",
    stop: "Stop",
    proof: "See proof of payment",
    proofBody: "Your payment is in a public record that nobody can change. Anyone can check it with this code:",
    proofWait: "Looking for your payment…",
    proofMissing: "We could not load the proof just now. Your payment is not affected.",
    test: "This is a test. The money has no value.",
  },
  fr: {
    name: "Français",
    locale: "fr-FR",
    states: {
      held: { title: "Votre argent vous attend", body: () => "Nous n'avons pas pu verser l'argent dans votre portefeuille. Il est gardé pour vous. Demandez à l'organisation qui vous a inscrit." },
      onTheWay: { title: "Votre argent arrive", body: ({ money }) => `Vous allez bientôt recevoir ${money} dans votre portefeuille. Vous n'avez rien à faire.` },
      past: { title: "Les jours de chaleur sont passés", body: ({ money, place }) => `Vous avez reçu ${money}. Si la météo annonce encore trois jours de chaleur inhabituelle ${place}, vous serez payé de nouveau tant que le fonds a de l'argent.` },
      ready: { title: "Vous êtes sur la liste", body: ({ money, place }) => `Il n'y a pas de paiement aujourd'hui. Si la météo annonce trois jours de chaleur inhabituelle ${place}, vous recevrez ${money} dans votre portefeuille. Vous n'avez rien à faire.` },
      notStarted: { title: "Ce fonds n'a pas commencé", body: () => "Vous êtes sur la liste, mais il n'y a pas encore d'argent dans le fonds." },
      ended: { title: "Ce fonds est terminé", body: () => "Il ne fera plus de paiement." },
    },
    stayHome: "Restez chez vous",
    today: "Aujourd'hui",
    listen: "Écouter ce message",
    stop: "Arrêter",
    proof: "Voir la preuve du paiement",
    proofBody: "Votre paiement est inscrit dans un registre public que personne ne peut modifier. Tout le monde peut le vérifier avec ce code :",
    proofWait: "Recherche de votre paiement…",
    proofMissing: "La preuve ne s'affiche pas pour le moment. Votre paiement n'est pas touché.",
    test: "Ceci est un test. Cet argent n'a pas de valeur.",
  },
};
