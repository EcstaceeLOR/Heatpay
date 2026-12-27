import type { Metadata } from "next";
import Link from "next/link";
import { getCity } from "@/lib/cities";
import { degrees, dollars, longDate, shortDate } from "@/lib/fundView";
import { forecastDays, LAST_PAID_DAY, replay, run, secondsOf } from "@/lib/replay";
import { results, split } from "@/lib/results";
import { Player, type Column, type Moment } from "./Player";
import styles from "./replay.module.css";

const { days, forecasts, began, ended, paidOn, firstPaidDay } = replay;
const town = getCity(replay.town).name;
const notice = began - paidOn;
const missed = firstPaidDay - began;

const range = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const between = (first: number, last: number) => range.formatRange(first * 86_400_000, last * 86_400_000).replace(/\s*–\s*/, " to ");
const on = (day: number) => range.format(day * 86_400_000);
const paidOut = dollars(BigInt(run.amount * run.workers));

export const metadata: Metadata = {
  title: `Replay: ${town}, August 2026`,
  description: `A replay of a past heatwave in ${town}, with the real forecasts and real test payments.`,
};

/** Room above the highest and below the lowest mark, in hundredths of a degree. */
const ROOM = 110;
const outlook = forecasts.map(forecastDays);
const gaps = [...days.map(({ real, limit }) => real - limit), ...outlook.flat().map(({ high, limit }) => high - limit)];
const lowest = Math.min(...gaps) - ROOM;
const highest = Math.max(...gaps) + ROOM;
const heightOf = (gap: number) => Math.round(((gap - lowest) / (highest - lowest)) * 1000) / 10;

const columns: Column[] = days.map(({ day, real, limit }) => ({
  day,
  date: String(new Date(day * 86_400_000).getUTCDate()),
  real: heightOf(real - limit),
  hot: real > limit,
  forecasts: outlook.map((columns) => {
    const column = columns.find((other) => other.day === day);
    return column ? { height: heightOf(column.high - column.limit), hot: column.hot } : null;
  }),
}));

const hotDays = outlook.map((columns) => columns.filter(({ hot }) => hot).length);
const [earlyDay, lateDay] = forecasts.map(({ day }) => day) as [number, number];
const says: Pick<Moment, "title" | "text" | "today" | "forecast" | "paid">[] = [
  { title: `${on(earlyDay)}. The money is locked.`, text: `An organisation puts in ${paidOut} test dollars for ${run.workers} outdoor workers. Nobody can take it out early.`, today: earlyDay, forecast: null, paid: false },
  { title: `${on(earlyDay)}. Not hot enough yet.`, text: `The forecast shows ${hotDays[0]} days above the limit. The rule needs 3 in a row, so nothing is paid.`, today: earlyDay, forecast: 0, paid: false },
  { title: `${on(lateDay)}. The rule is met.`, text: `The new forecast shows ${hotDays[1]} hot days in a row, starting on ${on(firstPaidDay)}.`, today: lateDay, forecast: 1, paid: false },
  { title: `${on(lateDay)}. The money is unlocked.`, text: "The contract decides this by itself.", today: lateDay, forecast: 1, paid: false },
  { title: `${on(lateDay)}. All ${run.workers} workers are paid.`, text: `Each one gets ${dollars(BigInt(run.amount))} test dollars, straight to their own wallet.`, today: lateDay, forecast: 1, paid: true },
];
const moments: Moment[] = says.map((moment, i) => ({ ...moment, at: secondsOf[i]! }));

const done = ["Fund locked", `Forecast of ${on(earlyDay)} delivered`, `Forecast of ${on(lateDay)} delivered`, "Money unlocked", `${run.workers} workers paid`];
const ranOn = longDate(Math.floor(run.steps[0]!.time / 86_400));

export default function ReplayPage() {
  const { right, never } = split(results.main);
  return (
    <main className={styles.page}>
      <header className={styles.top}>
        <Link className={styles.brand} href="/">HeatPay</Link>
        <span>Replay of a past event</span>
      </header>
      <div className={styles.head}>
        <h1>In {town}, the money would have arrived {notice} days before the heat</h1>
        <p>This heatwave was in August 2026. It is not happening now. The forecasts are the real ones Zeus made then. The payments are real transactions on a test network, but the workers are made up and the money has no value.</p>
      </div>

      <Player
        label="Replay: August 2026"
        columns={columns}
        horizon={heightOf(0)}
        moments={moments}
        ending={{
          title: `Paid on ${on(paidOn)}. The heat began on ${on(began)}.`,
          text: `The payment was for ${between(firstPaidDay, LAST_PAID_DAY)}. The heatwave really ran from ${between(began, ended)}, so the forecast missed its first ${missed} days. The money still came ${notice} days before it began.`,
          today: paidOn,
          forecast: 1,
          paid: true,
        }}
        paidFor={{ from: firstPaidDay - days[0]!.day, to: LAST_PAID_DAY - days[0]!.day, label: "Paid for" }}
        heatwave={{ from: began - days[0]!.day, to: ended - days[0]!.day, label: "The real heatwave" }}
      />
      <ul className={styles.key}>
        <li><i className={styles.line} />The town&apos;s heat limit</li>
        <li><i className={styles.sun} data-up="true" data-shown="true" />Really was above it</li>
        <li><i className={styles.sun} data-shown="true" />Was not above it</li>
        <li><i className={styles.ring} data-shown="true" />What the forecast said</li>
        <li><svg className={styles.house} data-shown="true" viewBox="0 0 32 32" aria-hidden="true"><path d="M3 14 L16 3 L29 14 V29 H3 Z" /></svg>Workers paid</li>
      </ul>

      <section className={styles.trust}>
        <h2>What this does not prove</h2>
        <div>
          <p><strong>We chose this heatwave because the rule caught it.</strong> In the full test it was right {right.length} times out of {results.main.payouts.length}, and it missed {never.length} heatwaves. <Link href="/results">See every result</Link>.</p>
          <p><strong>The calendar was set by hand.</strong> A replay needs a past date, so it runs on its own contract. On the main contract, the date comes from the network and nobody can change it.</p>
        </div>
      </section>

      <section className={styles.proof}>
        <div>
          <h2>The recorded run</h2>
          <p>We ran it on {ranOn}. Anyone can look up these transactions on the Bittensor EVM test network.</p>
        </div>
        <ol>
          {run.steps.map(({ hash }, i) => (
            <li key={hash}>
              <span>{secondsOf[i]} s</span>
              <div><strong>{done[i]}</strong><code>{hash}</code></div>
            </li>
          ))}
        </ol>
        <details>
          <summary>Every day in numbers</summary>
          <div className={styles.scroll} tabIndex={0} role="region" aria-label="Every day in numbers">
            <table>
              <thead><tr><th>Day</th><th>Real high</th><th>Limit</th>{forecasts.map(({ day }) => <th key={day}>Forecast on {shortDate(day)}</th>)}</tr></thead>
              <tbody>
                {days.map(({ day, real, limit }) => (
                  <tr key={day}>
                    <td>{longDate(day)}</td><td>{degrees(real)}</td><td>{degrees(limit)}</td>
                    {outlook.map((columns, i) => {
                      const column = columns.find((other) => other.day === day);
                      return <td key={i}>{column ? degrees(column.high) : "None"}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <footer className={styles.foot}>
        <p><a href="https://www.zeussubnet.com/">Powered by Zeus</a>. Forecasts: <a href="https://huggingface.co/datasets/orpheus-zeus/Zeus-API-forecasts">Zeus API forecasts archive</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. Real temperatures: ERA5 from the Copernicus Climate Change Service, through <a href="https://open-meteo.com/">Open-Meteo</a>, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
        <p className={styles.hash}>Fund {run.fund} on the replay contract {run.contract}</p>
      </footer>
    </main>
  );
}
