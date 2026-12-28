import type { Language } from "./message.ts";
import type { WorkerState } from "./workerView.ts";

/** Only languages a speaker has checked are shown to workers. Add "fr" and "ha" once they are. */
const CHECKED: Language[] = ["en"];
const ALL: Language[] = ["en", "ha", "fr"];

export const LANGUAGE_COOKIE = "language";

export function availableLanguages(): Language[] {
  return process.env.NODE_ENV === "production" ? CHECKED : ALL;
}

/** English, unless the worker has just chosen another language or chose one before. */
export function chooseLanguage(asked: unknown, remembered: unknown, available = availableLanguages()): Language {
  const known = (choice: unknown) => available.find((language) => language === choice);
  return known(asked) ?? known(remembered) ?? "en";
}

export type AlertText = Record<
  | "button" | "working" | "on" | "off" | "failed" | "blocked" | "iphone" | "unsupported"
  /** These are shown by the phone itself, not on the page. */
  | "welcomeTitle" | "welcomeBody" | "paidTitle",
  string
>;

type Facts = { money: string; place: string };
type Text = {
  name: string;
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
  alerts: AlertText;
};

export const workerText: Record<Language, Text> = {
  en: {
    name: "English",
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
    alerts: {
      button: "Tell me when I am paid",
      working: "One moment…",
      on: "Alerts are on. This phone will tell you when you are paid.",
      off: "Turn alerts off",
      failed: "That did not work. Please try again.",
      blocked: "Alerts are blocked on this phone. Allow notifications for this site in your phone's settings, then open this page again.",
      iphone: "To get alerts on an iPhone: tap the Share button, choose “Add to Home Screen”, then open HeatPay from there.",
      unsupported: "This browser cannot show alerts. Open this link in Chrome to get them.",
      welcomeTitle: "Alerts are on",
      welcomeBody: "We will tell you here when you are paid.",
      paidTitle: "You have been paid. Please stay home",
    },
  },
  fr: {
    name: "Français",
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
    alerts: {
      button: "Prévenez-moi quand je suis payé",
      working: "Un instant…",
      on: "Les alertes sont activées. Ce téléphone vous préviendra quand vous serez payé.",
      off: "Désactiver les alertes",
      failed: "Cela n'a pas marché. Réessayez, s'il vous plaît.",
      blocked: "Les alertes sont bloquées sur ce téléphone. Autorisez les notifications de ce site dans les réglages, puis rouvrez cette page.",
      iphone: "Pour recevoir les alertes sur un iPhone : touchez le bouton Partager, choisissez « Sur l'écran d'accueil », puis ouvrez HeatPay depuis cet écran.",
      unsupported: "Ce navigateur ne peut pas afficher les alertes. Ouvrez ce lien dans Chrome pour les recevoir.",
      welcomeTitle: "Les alertes sont activées",
      welcomeBody: "Nous vous préviendrons ici quand vous serez payé.",
      paidTitle: "Vous avez été payé. Restez chez vous",
    },
  },
  ha: {
    name: "Hausa",
    states: {
      held: { title: "Kuɗinku suna jiran ku", body: () => "Ba mu iya saka kuɗin a walat ɗinku ba. An ajiye muku su. Don Allah ku tambayi ƙungiyar da ta yi muku rajista." },
      onTheWay: { title: "Kuɗinku suna kan hanya", body: ({ money }) => `Za ku samu ${money} a walat ɗinku nan ba da daɗewa ba. Ba sai kun yi komai ba.` },
      past: { title: "Ranakun zafi sun wuce", body: ({ money, place }) => `An biya ku ${money}. Idan hasashen yanayi ya sake nuna kwana uku na zafi fiye da yadda aka saba ${place}, za a sake biyan ku muddin akwai kuɗi a asusun.` },
      ready: { title: "Kuna cikin jerin", body: ({ money, place }) => `Babu biyan kuɗi a yau. Idan hasashen yanayi ya nuna kwana uku na zafi fiye da yadda aka saba ${place}, za ku samu ${money} a walat ɗinku. Ba sai kun yi komai ba.` },
      notStarted: { title: "Asusun bai fara aiki ba", body: () => "Kuna cikin jerin, amma har yanzu babu kuɗi a asusun." },
      ended: { title: "Asusun ya ƙare", body: () => "Ba za a sake biyan kuɗi daga gare shi ba." },
    },
    stayHome: "Ku zauna a gida",
    today: "Yau",
    listen: "Ku saurari saƙon",
    stop: "Dakatar",
    proof: "Ku duba shaidar biya",
    proofBody: "An rubuta biyan kuɗinku a bayanan da kowa zai iya gani, kuma babu mai iya sauya su. Kowa zai iya tabbatarwa da wannan lambar:",
    proofWait: "Ana neman shaidar biyan kuɗinku…",
    proofMissing: "Ba mu iya nuna shaidar ba a yanzu. Wannan bai shafi kuɗin da aka biya ku ba.",
    test: "Wannan gwaji ne. Kuɗin ba su da wata daraja.",
    alerts: {
      button: "Ku sanar da ni idan an biya ni",
      working: "Ku ɗan jira…",
      on: "An kunna sanarwa. Wannan wayar za ta sanar da ku idan an biya ku.",
      off: "Kashe sanarwa",
      failed: "Bai yi aiki ba. Don Allah ku sake gwadawa.",
      blocked: "An toshe sanarwa a wannan wayar. Ku ba wannan shafin izinin sanarwa a saitunan wayarku, sannan ku sake buɗe shafin.",
      iphone: "Don samun sanarwa a iPhone: ku taɓa maɓallin Share, ku zaɓi “Add to Home Screen”, sannan ku buɗe HeatPay daga can.",
      unsupported: "Wannan burauzar ba za ta iya nuna sanarwa ba. Ku buɗe wannan mahaɗin a Chrome.",
      welcomeTitle: "An kunna sanarwa",
      welcomeBody: "Za mu sanar da ku a nan idan an biya ku.",
      paidTitle: "An biya ku. Don Allah ku zauna a gida",
    },
  },
};
