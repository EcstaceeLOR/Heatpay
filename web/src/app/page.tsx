import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { dollars, longDate, townName, viewFund, weekday, type FundReading, type FundState, type FundView } from "@/lib/fundView";
import { readLiveFunds } from "@/lib/liveFunds";
import { AutoRefresh } from "./AutoRefresh";
import styles from "./home.module.css";
import { Top } from "./Top";
import { Towns } from "./Towns";
import { Week } from "./Week";
import week from "./week.module.css";

/** A town where money is moving, or has just moved, is shown first. */
const HAPPENING: FundState[] = ["paying", "due", "short", "paid"];

const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export default function Home() {
  return (
    <main>
      <div className={styles.screen}>
        <Suspense fallback={<Waiting title="Reading the week ahead from the network" text="This can take a few seconds." />}>
          <Live />
        </Suspense>
      </div>
      <nav className={styles.more} aria-label="More about HeatPay">
        <Link href="/start"><strong>Start a fund</strong>Choose a town, add your workers and lock the money.</Link>
        <Link href="/replay"><strong>Replay a past heatwave</strong>Tunis, August 2026, with the forecasts as they came in.</Link>
        <Link href="/results"><strong>Was the rule right?</strong>Every payout it would have made, mistakes included.</Link>
      </nav>
    </main>
  );
}

async function Live() {
  await connection();
  const live = await readLiveFunds();
  if (!live) {
    return (
      <>
        <AutoRefresh seconds={10} />
        <Waiting title="The network is not answering just now" text="The money is not affected. This page tries again by itself." />
      </>
    );
  }
  const happening = ({ view }: { view: FundView }) => Number(HAPPENING.includes(view.state));
  const funds = live.funds.map((fund) => ({ fund, view: viewFund(fund) })).sort((a, b) => happening(b) - happening(a));
  const readAt = clock.format(live.readAt);
  // An older reading is already being replaced, so look again soon.
  const old = Date.now() - live.readAt > 90_000;
  return (
    <>
      <AutoRefresh key={String(old)} seconds={old ? 5 : 60} />
      <Towns towns={funds.map(({ fund, view }) => ({ fund: fund.id, name: townName(fund), screen: <Town fund={fund} view={view} readAt={readAt} /> }))} />
    </>
  );
}

function Town({ fund, view, readAt }: { fund: FundReading; view: FundView; readAt: string }) {
  const limit = view.days.find((column) => column.limit !== null)?.limit;
  return (
    <>
      <div className={styles.head}>
        <div>
          <h1>{view.headline}</h1>
          <p>HeatPay pays outdoor workers before a heatwave arrives, so they can afford to stay home.</p>
        </div>
        <Link className={styles.action} href={`/funds/${fund.id}`}>{view.payout ? "See the proof of payment" : "See this fund"}</Link>
      </div>
      <Week fund={fund} view={view} />
      <div className={styles.money}>
        <p className={styles.rule}>
          <strong>The dashed line is the town&apos;s limit{limit ? "," : "."}</strong>{limit ? ` about ${Math.round(limit / 100)}°C this week.` : ""} Above it, the heat is unusual for {townName(fund)}. Three days above it in a row release the money.
        </p>
        <p><strong>{dollars(view.sent)}</strong> test dollars sent</p>
        <p><strong>{dollars(view.left)}</strong> test dollars left in the fund</p>
      </div>
      <p className={styles.note}>
        Live from the network, read at {readAt} UTC.{" "}
        {fund.forecast && `The newest forecast is from ${weekday(fund.forecast.day)} ${longDate(fund.forecast.day)}, and a new one comes every morning. `}
        Forecast: <a href="https://www.zeussubnet.com/">Powered by Zeus</a>. You are trusting HeatPay to deliver it honestly.
        This is a test network: the workers are made up, and test dollars stand in for US dollars but have no value.
      </p>
    </>
  );
}

function Waiting({ title, text }: { title: string; text: string }) {
  return (
    <>
      <Top />
      <div className={styles.head}><div><h1>{title}</h1><p>HeatPay pays outdoor workers before a heatwave arrives, so they can afford to stay home.</p></div></div>
      <div className={week.week}>
        <div className={week.today}><strong>Today</strong></div>
        <p className={week.emptyWeek}>{text}</p>
      </div>
    </>
  );
}
