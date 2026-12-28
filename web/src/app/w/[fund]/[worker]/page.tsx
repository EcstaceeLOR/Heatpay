import type { Metadata } from "next";
import { Noto_Sans } from "next/font/google";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { isAddress, type Address } from "viem";
import { AutoRefresh } from "@/app/AutoRefresh";
import { quickDraft } from "@/lib/cachedDraft";
import { completeMessage, dayPart, localeOf, moneyText, placeName } from "@/lib/message";
import { readFund, readProof, readWorker } from "@/lib/readFund";
import { availableLanguages, chooseLanguage, LANGUAGE_COOKIE, workerText } from "@/lib/workerText";
import { viewWorker } from "@/lib/workerView";
import { Alerts } from "./Alerts";
import { Languages } from "./Languages";
import { Listen } from "./Listen";
import { Scene } from "./Scene";
import styles from "./worker.module.css";

/** Our own fonts have no ɓ, ɗ or ƙ. Phones only download this one for a Hausa page. */
const hausaFont = Noto_Sans({ subsets: ["latin", "latin-ext"], weight: "variable", preload: false, variable: "--font-hausa" });

type Props = {
  params: Promise<{ fund: string; worker: string }>;
  searchParams: Promise<{ lang?: string | string[] }>;
};

/** A worker's own page. It must not turn up in a search engine, or pass its address to other sites. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { fund, worker } = await params;
  return {
    title: "Your payment",
    robots: { index: false, follow: false },
    referrer: "no-referrer",
    manifest: `/w/${encodeURIComponent(fund)}/${encodeURIComponent(worker)}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: "HeatPay" },
  };
}

export default async function WorkerPage({ params, searchParams }: Props) {
  await connection();
  const [{ fund: id, worker }, { lang }, jar] = await Promise.all([params, searchParams, cookies()]);
  if (!/^[1-9]\d{0,8}$/.test(id) || !isAddress(worker, { strict: false })) notFound();
  const fund = await readFund(Number(id));
  if (!fund) notFound();
  const language = chooseLanguage(lang, jar.get(LANGUAGE_COOKIE)?.value);
  const [place, draft] = await Promise.all([readWorker(fund, worker), quickDraft(language)]);
  if (!place) notFound();

  const { state, days, payout } = viewWorker(fund, place.index, place.held);
  const text = workerText[language];
  const locale = localeOf(language);
  const languages = availableLanguages();
  const money = moneyText(fund.amountPerWorker, language);
  const title = state === "paid" ? money[0]!.toUpperCase() + money.slice(1) : text.states[state].title;
  const message = state === "paid"
    ? completeMessage(language, { city: fund.cityId, firstDay: days[0]!, lastDay: days.at(-1)!, amount: fund.amountPerWorker }, draft).text
    : text.states[state].body({ money, place: placeName(fund.cityId, language) });
  const spoken = state === "paid" ? message : `${title}. ${message}`;
  const publicKey = process.env.ALERTS_PUBLIC_KEY?.trim();
  const alerts = publicKey && state !== "ended" && <Alerts fund={fund.id} worker={worker} publicKey={publicKey} language={language} text={text.alerts} />;

  return (
    <main className={`${styles.page} ${language === "ha" ? `${hausaFont.variable} ${styles.hausa}` : ""}`} lang={language}>
      {state === "onTheWay" && <AutoRefresh seconds={15} />}
      {languages.length > 1 && <Languages languages={languages.map((id) => ({ id, name: workerText[id].name }))} current={language} cookie={LANGUAGE_COOKIE} />}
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
                <span>{day === fund.today ? text.today : dayPart(day, "weekday", language)}</span>
                <strong>{dayPart(day, "day", language)}</strong>
                <span>{dayPart(day, "month", language)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <div className={styles.body}>
        {state !== "paid" && alerts}
        <Listen key={spoken} text={spoken} locale={locale} listen={text.listen} stop={text.stop} />
        {state === "paid" && alerts}
        {(state === "paid" || state === "past") && payout !== null && (
          <details className={styles.proof}>
            <summary>{text.proof}</summary>
            <Suspense fallback={<p>{text.proofWait}</p>}>
              <Proof fund={fund.id} payout={payout} workers={fund.workers} worker={worker} body={text.proofBody} missing={text.proofMissing} locale={locale} />
            </Suspense>
          </details>
        )}
        <p className={styles.foot}>HeatPay. {text.test}</p>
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
