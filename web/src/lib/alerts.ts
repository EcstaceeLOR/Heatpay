import { createHash } from "node:crypto";
import type { Address } from "viem";
import type { FundReading } from "./fundView.ts";
import { completeMessage, type Language } from "./message.ts";
import { workerText } from "./workerText.ts";
import { viewWorker } from "./workerView.ts";

/** Where a phone's own push service (Google, Apple, Mozilla or Microsoft) takes messages for it. */
export type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };

export type SignUp = {
  subscription: Subscription;
  language: Language;
  /** The last payout this phone has been told about, or 0. */
  seen: number;
};

export type AlertMessage = { title: string; body: string; url: string; tag: string; lang: Language };

export type AlertStore = {
  list: () => Promise<string[]>;
  read: (path: string) => Promise<SignUp | null>;
  save: (path: string, signUp: SignUp) => Promise<void>;
  remove: (paths: string[]) => Promise<void>;
};

export type AlertTools = {
  store: AlertStore;
  /** "gone" when the phone no longer takes messages. Fails if the message may work later. */
  push: (subscription: Subscription, message: AlertMessage, secondsToLive: number) => Promise<"sent" | "gone">;
  readFund: (id: number) => Promise<FundReading | null>;
  readWorker: (fund: FundReading, worker: Address) => Promise<{ index: number; held: bigint } | null>;
};

export type AlertTotals = { sent: number; gone: number; failed: number };

const HOT_DAYS = 3;
/** Sign-ups are deleted this many days after their fund ends. */
const KEEP_DAYS = 14;
const AT_ONCE = 10;
const DAY = 86_400;

/** Our server sends to this address, so only the push services themselves are allowed. */
const PUSH_SERVICES = /^(fcm\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)+(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com))$/;

/** Check what a browser sent us. Null if it is not a subscription we can use. */
export function readSubscription(value: unknown): Subscription | null {
  const { endpoint, keys } = (value ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  const { p256dh, auth } = keys ?? {};
  if (typeof endpoint !== "string" || endpoint.length > 1_000 || typeof p256dh !== "string" || typeof auth !== "string") return null;
  if (!/^[\w-]{87}=?$/.test(p256dh) || !/^[\w-]{22}(==)?$/.test(auth)) return null;
  const url = URL.parse(endpoint);
  if (!url || url.protocol !== "https:" || url.port || url.username || !PUSH_SERVICES.test(url.hostname)) return null;
  return { endpoint, keys: { p256dh, auth } };
}

/** Each phone has its own place, which only someone who knows its endpoint can work out. */
export function alertPath(fundId: number, worker: Address, endpoint: string): string {
  return `alerts/${fundId}/${worker.toLowerCase()}/${createHash("sha256").update(endpoint).digest("hex")}.json`;
}

/**
 * Sign a phone up for a worker's payments. It first gets a message saying so: that shows the worker
 * what to expect, and nothing is stored for a phone that does not take messages. A phone that is
 * signed up already only changes its language.
 */
export async function signUp(
  { fundId, worker, subscription, language }: { fundId: number; worker: Address; subscription: Subscription; language: Language },
  { store, push, readFund, readWorker }: AlertTools,
): Promise<"on" | "unknown" | "ended" | "refused"> {
  const fund = await readFund(fundId);
  const place = fund && (await readWorker(fund, worker));
  if (!fund || !place) return "unknown";
  const { state, payout } = viewWorker(fund, place.index, place.held);
  if (state === "ended") return "ended";
  const path = alertPath(fundId, worker, subscription.endpoint);
  const known = await store.read(path);
  if (known) {
    if (known.language !== language) await store.save(path, { ...known, language });
    return "on";
  }
  const { welcomeTitle, welcomeBody } = workerText[language].alerts;
  const welcome = { title: welcomeTitle, body: welcomeBody, url: pageOf(fundId, worker), tag: `${fundId}-on`, lang: language };
  if ((await push(subscription, welcome, DAY)) === "gone") return "refused";
  // Someone paid already is looking at the news, so only tell them about the next time.
  await store.save(path, { subscription, language, seen: state === "paid" ? payout! : 0 });
  return "on";
}

/**
 * Tell every signed-up worker whose money has arrived and whose hot days are not over. What to send
 * is decided from the network, and each phone remembers its last payout, so this can run at any time.
 */
export async function sendAlerts({ store, push, readFund, readWorker }: AlertTools): Promise<AlertTotals> {
  const totals: AlertTotals = { sent: 0, gone: 0, failed: 0 };
  const byFund = new Map<number, string[]>();
  for (const path of await store.list()) {
    const id = Number(path.split("/")[1]);
    byFund.set(id, [...(byFund.get(id) ?? []), path]);
  }

  for (const [id, paths] of byFund) {
    const fund = await readFund(id).catch(() => undefined);
    if (fund === undefined) totals.failed += paths.length;
    if (!fund) continue;
    if (fund.today > fund.endDay + KEEP_DAYS) {
      await store.remove(paths);
      continue;
    }
    const latest = fund.payouts.at(-1);
    if (!latest || latest.spellStart + HOT_DAYS <= fund.today) continue;
    const secondsToLive = Math.max(3_600, (latest.spellStart + HOT_DAYS) * DAY - Math.floor(Date.now() / 1000));

    const tell = async (path: string) => {
      const saved = await store.read(path);
      if (!saved || saved.seen >= latest.number) return;
      const worker = path.split("/")[2] as Address;
      const place = await readWorker(fund, worker);
      if (!place) return;
      const { state, payout, days } = viewWorker(fund, place.index, place.held);
      if (state !== "paid" || payout !== latest.number) return;
      const { language } = saved;
      const body = completeMessage(language, { city: fund.cityId, firstDay: days[0]!, lastDay: days.at(-1)!, amount: fund.amountPerWorker }, null).text;
      const message = { title: workerText[language].alerts.paidTitle, body, url: pageOf(id, worker), tag: `${id}-${payout}`, lang: language };
      if ((await push(saved.subscription, message, secondsToLive)) === "gone") {
        await store.remove([path]);
        totals.gone++;
      } else {
        await store.save(path, { ...saved, seen: payout });
        totals.sent++;
      }
    };
    for (let i = 0; i < paths.length; i += AT_ONCE) {
      const results = await Promise.allSettled(paths.slice(i, i + AT_ONCE).map(tell));
      totals.failed += results.filter(({ status }) => status === "rejected").length;
    }
  }
  return totals;
}

const pageOf = (fundId: number, worker: Address) => `/w/${fundId}/${worker}`;
