import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { isAddress, type Address } from "viem";
import { AutoRefresh } from "@/app/AutoRefresh";
import { quickDraft } from "@/lib/cachedDraft";
import { completeMessage, moneyText, placeName } from "@/lib/message";
import { readFund, readProof, readWorker } from "@/lib/readFund";
import { availableLanguages, chooseLanguage, workerText } from "@/lib/workerText";
import { viewWorker } from "@/lib/workerView";
import { Listen } from "./Listen";
import { Scene } from "./Scene";
import styles from "./worker.module.css";

type Props = {
  params: Promise<{ fund: string; worker: string }>;
  searchParams: Promise<{ lang?: string | string[] }>;
};

/** A worker's own page. It must not turn up in a search engine, or pass its address to other sites. */
export const metadata: Metadata = { title: "Your payment", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function WorkerPage({ params, searchParams }: Props) {
  await connection();
  const [{ fund: id, worker }, { lang }] = await Promise.all([params, searchParams]);
  if (!/^[1-9]\d{0,8}$/.test(id) || !isAddress(worker, { strict: false })) notFound();
  const fund = await readFund(Number(id));
  if (!fund) notFound();
  const language = chooseLanguage(lang, fund.cityId);
  const [place, draft] = await Promise.all([readWorker(fund, worker), quickDraft(language)]);
  if (!place) notFound();

  const { state, days, payout } = viewWorker(fund, place.index, place.held);
  const text = workerText[language];
  const money = moneyText(fund.amountPerWorker, language);
  const title = state === "paid" ? money : text.states[state].title;
  const message = state === "paid"
    ? completeMessage(language, { city: fund.cityId, firstDay: days[0]!, lastDay: days.at(-1)!, amount: fund.amountPerWorker }, draft).text
    : text.states[state].body({ money, place: placeName(fund.cityId, language) });
  const spoken = state === "paid" ? message : `${title}. ${message}`;
  const part = (day: number, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(text.locale, { ...options, timeZone: "UTC" }).format(day * 86_400_000);

  return (
    <main className={styles.page} lang={language}>
      {state === "onTheWay" && <AutoRefresh seconds={15} />}
      <Scene />
      <div className={styles.body}>
        <h1>{title}</h1>
        <p className={styles.message}>{message}</p>
      </div>
      {days.length > 0 && (
        <section className={styles.days}>
          <h2>{text.stayHome}</h2>
          <ol>
            {days.map((day) => (
              <li key={day}>
                <span>{day === fund.today ? text.today : part(day, { weekday: "long" })}</span>
                <strong>{part(day, { day: "numeric" })}</strong>
                <span>{part(day, { month: "long" })}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <div className={styles.body}>
        <Listen key={spoken} text={spoken} locale={text.locale} listen={text.listen} stop={text.stop} />
        {(state === "paid" || state === "past") && payout !== null && (
          <details className={styles.proof}>
            <summary>{text.proof}</summary>
            <Suspense fallback={<p>{text.proofWait}</p>}>
              <Proof fund={fund.id} payout={payout} workers={fund.workers} worker={worker} body={text.proofBody} missing={text.proofMissing} locale={text.locale} />
            </Suspense>
          </details>
        )}
        <p className={styles.foot}>
          HeatPay. {text.test}
          {availableLanguages().filter((other) => other !== language).map((other) => (
            <a key={other} href={`?lang=${other}`} lang={other}>{workerText[other].name}</a>
          ))}
        </p>
      </div>
    </main>
  );
}

type ProofProps = { fund: number; payout: number; workers: number; worker: Address; body: string; missing: string; locale: string };

async function Proof({ fund, payout, workers, worker, body, missing, locale }: ProofProps) {
  const proof = await readProof(fund, payout, workers).catch(() => null);
  const mine = proof?.transactions.find(({ paidTo }) => paidTo.some((address) => address.toLowerCase() === worker.toLowerCase()));
  if (!mine) return <p>{missing}</p>;
  return (
    <>
      <p>{body}</p>
      <code>{mine.hash}</code>
      <p>{new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }).format(mine.time)} UTC</p>
    </>
  );
}
