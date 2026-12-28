import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type CSSProperties } from "react";
import { heatPayAddress } from "@/lib/chain";
import { cachedWarnings } from "@/lib/cachedWarnings";
import { daysToCompare, degrees, dollars, heightScale, longDate, shortDate, townName, viewFund, weekday, type DayColumn, type FundReading, type FundView } from "@/lib/fundView";
import { readFund, readProof } from "@/lib/readFund";
import { AutoRefresh } from "@/app/AutoRefresh";
import styles from "./fund.module.css";
import { TakeBack } from "./TakeBack";

type Props = { params: Promise<{ id: string }> };

async function load({ params }: Props): Promise<FundReading> {
  await connection();
  const { id } = await params;
  const fund = /^[1-9]\d{0,8}$/.test(id) ? await readFund(Number(id)) : null;
  return fund ?? notFound();
}

/** The funds we opened ourselves, with made-up workers. */
const DEMO_FUNDS = [1, 2, 3];

export async function generateMetadata(props: Props): Promise<Metadata> {
  // A network failure is shown by the page itself, not by its title.
  const { id } = await props.params;
  return { title: `Fund ${id}` };
}

export default async function FundPage(props: Props) {
  const fund = await load(props);
  const view = viewFund(fund);
  const moving = view.state === "due" || view.state === "paying";

  return (
    <main className={styles.page}>
      <AutoRefresh seconds={moving ? 15 : 120} />
      <header className={styles.top}>
        <Link className={styles.brand} href="/">HeatPay</Link>
        <span>{townName(fund)}, fund {fund.id}</span>
      </header>
      <div className={styles.head}>
        <h1>{view.headline}</h1>
        <p>{explain(fund, view)}</p>
      </div>

      <Week fund={fund} view={view} />

      <section className={styles.money} aria-label="Money">
        <p><strong>{dollars(view.left)}</strong> test dollars in the fund</p>
        {view.promised > 0n && <p><strong>{dollars(view.promised)}</strong> on its way to workers</p>}
        <p><strong>{dollars(view.sent)}</strong> paid out so far</p>
        <p><strong>{dollars(fund.amountPerWorker)}</strong> for each of {fund.workers} workers, each heatwave</p>
      </section>

      {fund.status === "active" && fund.today > fund.endDay && <TakeBack fundId={fund.id} organisation={fund.organisation} left={dollars(view.left)} />}

      <section className={styles.details}>
        <div>
          <h2>What counts as unusual heat</h2>
          <p>The dashed line is the limit for this town on that date. It is never below 35°C. Three days in a row above it, starting 2 to 5 days after the forecast, release the money.</p>
          <p>This covers <strong>unusual</strong> heat, not all dangerous heat. A normal hot day can still harm people. <Link href="/results">See how often the rule was right</Link>.</p>
          <p>The fund runs from {longDate(fund.startDay)} to {longDate(fund.endDay)}. After that, the organisation can take back unused money on this page.</p>
        </div>
        <div>
          <h2>Official warnings and news</h2>
          <Suspense fallback={<p>Looking for warnings. This can take half a minute…</p>}>
            <Warnings fund={fund} view={view} />
          </Suspense>
        </div>
        <div>
          <h2>Proof of payment</h2>
          {view.payout ? (
            <Suspense key={view.payout.number} fallback={<p>Looking up the transactions…</p>}>
              <ProofList fund={fund} payout={view.payout} />
            </Suspense>
          ) : (
            <p>No payment to show now. When money goes out, its transactions appear here.</p>
          )}
        </div>
      </section>

      <footer className={styles.foot}>
        {fund.cityName ? (
          <p><a href="https://www.zeussubnet.com/">Powered by Zeus</a> weather forecasts. You are trusting HeatPay to deliver the forecast honestly. After that, the contract decides and nobody can change the rule.</p>
        ) : (
          <p><strong>This is a test fund. The town and its forecast are made up.</strong> The payments really happened on the test network.</p>
        )}
        <p>Test network: this money has no value{DEMO_FUNDS.includes(fund.id) && ", and the workers are made up"}.</p>
        <p className={styles.hash}>Contract {heatPayAddress}</p>
      </footer>
    </main>
  );
}

function explain(fund: FundReading, { state }: FundView): string {
  const { forecast, today } = fund;
  const source = forecast ? `The last forecast is from ${longDate(forecast.day)}.` : "No forecast has arrived for this town yet.";
  switch (state) {
    case "draft": return "No money is protected and no payment can happen until the organisation locks it.";
    case "due": return "The rule is met. Payments can start now.";
    case "short": return "The rule is met, but there is not enough money to pay every worker. The organisation needs to add more.";
    case "paying": return "Payments go out in groups. This page updates by itself.";
    case "paid": return "The money went to every worker's own wallet.";
    case "ended": return fund.balance > 0n ? "No more payments will be made. The organisation can take back what is left." : "No more payments will be made, and no money is left in it.";
    case "waiting": return source;
    case "calm": return forecast?.day === today ? "Today's forecast is in, and no payment is due." : source;
  }
}

function Week({ fund, view }: { fund: FundReading; view: FundView }) {
  const { payout, days } = view;
  const height = heightScale(days);
  const done = payout?.workersDone ?? 0;
  const finished = payout !== null && done >= fund.workers;
  return (
    <div className={styles.week}>
      <div className={styles.today} data-paid={finished}>
        <p><strong>Today</strong><br />{weekday(fund.today)} {shortDate(fund.today)}</p>
        <p><span className={styles.count}>{done}</span>of {fund.workers} workers {payout ? "paid" : "paid. None due"}</p>
      </div>
      {days.length > 0 ? (
        <ol className={styles.days}>
          {days.map((column) => <Day key={column.day} {...column} height={height} />)}
        </ol>
      ) : (
        <p className={styles.emptyWeek}>The coming days appear here when the next forecast arrives.</p>
      )}
    </div>
  );
}

function Day({ day, high, limit, hot, height }: DayColumn & { height: (value: number) => number }) {
  if (high === null) {
    return (
      <li className={styles.skipped}>
        <strong>{weekday(day)}</strong>
        <span>{shortDate(day)}</span>
        <span>Payments need 2 days&apos; notice</span>
      </li>
    );
  }
  const over = hot && limit !== null ? high - limit : 0;
  const level = !hot ? 0 : over >= 250 ? 3 : over >= 100 ? 2 : 1;
  const style = { "--high": `${height(high)}%`, "--limit": limit === null ? undefined : `${height(limit)}%` } as CSSProperties;
  return (
    <li className={styles.day} data-level={level} style={style}>
      <span className={styles.bar} />
      {limit !== null && <span className={styles.limit} />}
      <span className={styles.label}>
        <span className={styles.high}>{degrees(high)}</span>
        <strong>{weekday(day)}</strong>
        <span>{shortDate(day)}</span>
        <span>{limit === null ? "Outside the fund" : `Limit ${degrees(limit)}`}</span>
      </span>
    </li>
  );
}

const clock = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

async function ProofList({ fund, payout }: { fund: FundReading; payout: { number: number; workersDone: number } }) {
  const proof = await readProof(fund.id, payout.number, fund.workers).catch(() => null);
  if (!proof) return <p>The transactions could not be loaded just now. The payment figures above are still correct.</p>;
  return (
    <>
      <p>Anyone can look up these transactions on the Bittensor EVM test network. Times are UTC.</p>
      <ol className={styles.proof}>
        {proof.transactions.map(({ hash, unlocked, paidTo, failed, time }) => (
          <li key={hash}>
            <strong>{unlocked ? "Money unlocked" : `${paidTo.length} ${paidTo.length === 1 ? "worker" : "workers"} paid`}{failed > 0 && `, ${failed} held for collection`}</strong>
            <span>{clock.format(time)}</span>
            <code className={styles.hash}>{hash}</code>
          </li>
        ))}
      </ol>
      {!proof.complete && payout.workersDone >= fund.workers && <p>Some transactions were not found in the first two days, so this list is not complete.</p>}
    </>
  );
}

async function Warnings({ fund, view }: { fund: FundReading; view: FundView }) {
  if (!fund.cityId) return <p>None, because this town is made up.</p>;
  const days = daysToCompare(fund, view);
  if (!days) return <p>We look for these once today&apos;s forecast is in, to see whether others agree with it.</p>;
  const warnings = await cachedWarnings({ city: fund.cityId, today: fund.today, ...days });
  const period = `${shortDate(days.firstDay)} to ${shortDate(days.lastDay)}`;
  if (!warnings) return <p>We could not look for warnings just now. This never affects payments.</p>;
  const says = {
    agrees: days.heatExpected ? "Agrees: it expects this heat too" : "Agrees: no unusual heat",
    disagrees: days.heatExpected ? "Does not agree: no unusual heat" : "Does not agree: it expects unusual heat",
    unclear: "Does not say if the heat is unusual",
  };
  return (
    <>
      <p>
        {warnings.length > 0 ? `What others say about ${period}.` : `We found no warning or news about ${period}. That does not mean the forecast is wrong.`}{" "}
        These are for you to compare. They cannot start or stop a payment.
      </p>
      <ul className={styles.proof}>
        {warnings.map(({ url, site, official, published, quote, verdict }) => (
          <li key={url}>
            <strong>{says[verdict]}</strong>
            <q>{quote}</q>
            <span>
              <a href={url} rel="noreferrer nofollow">{site}</a>, {official ? "official weather service" : "news"}{published && `, ${shortDate(Date.parse(published) / 86_400_000)}`}
            </span>
          </li>
        ))}
      </ul>
      {warnings.length > 0 && <p>Found with Desearch and compared by an AI on Chutes, which can make mistakes. Open the link to check.</p>}
    </>
  );
}
