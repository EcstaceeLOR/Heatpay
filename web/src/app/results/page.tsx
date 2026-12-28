import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Brand } from "@/app/Brand";
import { longDate, shortDate } from "@/lib/fundView";
import { aboveLimit, heightOf, isOffScale, results, split, townCountry, townName as name, worstShortfall, type Heatwave, type Payout, type TestTown } from "@/lib/results";
import styles from "./results.module.css";

export const metadata: Metadata = {
  title: "How often the rule was right",
  description: "Every payout our heat rule would have made in a test on past forecasts, including the false alarms and the heatwaves it missed.",
};

const { main, fresh, south, normalHeat } = results;
const groups = split(main);
const freshGroups = split(fresh);
const southGroups = split(south);

const degrees = (value: number) => `${(value / 100).toFixed(1)}°`;
const count = (number: number, word: string) => `${number.toLocaleString("en")} ${word}${number === 1 ? "" : "s"}`;
const listOf = (towns: readonly TestTown[]) => new Intl.ListFormat("en-GB").format(towns.map(name));
/** Fill the page's width, with up to seven pictures in a row. */
const columns = (pictures: number) => ({ "--columns": Math.min(pictures, 7) }) as CSSProperties;
const range = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const dates = (first: number, last: number) => range.formatRange(first * 86_400_000, last * 86_400_000);
const hotDays = ({ real, limit }: Payout) => aboveLimit(real, limit).filter((gap) => gap > 0).length;

export default function ResultsPage() {
  const { right, falseAlarms, before, after, never } = groups;
  const heldBack = never.filter((wave) => wave.forecast).length;
  const quietTowns = fresh.towns.filter((town) => !fresh.heatwaves.some((wave) => wave.town === town) && !fresh.payouts.some((payout) => payout.town === town));
  return (
    <main className={styles.page}>
      <header className={styles.top}>
        <Brand />
        <span>A test on past forecasts. No money moved.</span>
      </header>
      <div className={styles.head}>
        <h1>Our rule was right {right.length} times out of&nbsp;{main.payouts.length}. It also missed {count(never.length, "heatwave")}.</h1>
        <p>We took {main.forecasts.toLocaleString("en")} daily Zeus forecasts for {main.towns.length} towns, from {longDate(main.firstForecast)} to {longDate(main.lastForecast)}. We checked when our rule would have paid, and what the weather really did.</p>
      </div>

      <section className={styles.answers}>
        <div>
          <h2>When it paid, was it right?</h2>
          <Tally icon="up" number={right.length}>right: at least 2 of the 3 days were unusually hot</Tally>
          <Tally icon="down" number={falseAlarms.length}>false alarms: at most 1 of the 3 days was unusually hot</Tally>
        </div>
        <div>
          <h2>When a heatwave came, did it pay?</h2>
          <Tally icon="before" number={before.length}>paid before it began</Tally>
          <Tally icon="after" number={after.length}>paid after it began</Tally>
          <Tally icon="never" number={never.length}>never paid</Tally>
        </div>
      </section>

      <section className={styles.group}>
        <div className={styles.intro}>
          <h2>The {falseAlarms.length} false alarms</h2>
          <p>Think of the town&apos;s limit as the horizon. A sun above it is a day that really was unusually hot. The forecast put all three days above the line, which is why the rule paid. It was close: no real high was more than {degrees(worstShortfall(falseAlarms))} below the line.</p>
          <ul className={styles.key}>
            <li><i className={styles.sun} data-up="true" />Really was above the limit</li>
            <li><i className={styles.sun} />Was at the limit or below it</li>
            <li><i className={styles.ring} />What the forecast said</li>
          </ul>
        </div>
        <ol className={styles.scenes} style={columns(falseAlarms.length)}>{falseAlarms.map((payout) => <PayoutScene key={`${payout.town}${payout.firstDay}`} {...payout} />)}</ol>
      </section>

      <section className={styles.group}>
        <div className={styles.intro}>
          <h2>The {never.length} heatwaves it missed</h2>
          <p>Each had three or more unusually hot days in a row, and workers would have received nothing for it. For {never.length - heldBack} of them, the forecast did not show three such days in a row, 2 to 5 days ahead.{heldBack > 0 && ` For the other ${heldBack} it did, but our rule does not pay again for heat that starts within 7 days of the last days it paid for.`} The number under each picture is the hottest day.</p>
        </div>
        <ol className={styles.scenes} style={columns(never.length)}>{never.map((wave) => <WaveScene key={`${wave.town}${wave.firstDay}`} {...wave} />)}</ol>
      </section>

      <section className={styles.group}>
        <div className={styles.intro}>
          <h2>The {right.length} times it was right</h2>
          <p>You can <Link href="/replay">watch one of them as a replay</Link>.</p>
        </div>
        <ol className={styles.scenes} style={columns(right.length)}>{right.map((payout) => <PayoutScene key={`${payout.town}${payout.firstDay}`} {...payout} />)}</ol>
      </section>

      <section className={styles.trust}>
        <h2>Before you trust these numbers</h2>
        <div>
          <p><strong>We changed the rule after seeing this data.</strong> At first it looked up to 12 days ahead. That gave {count(main.firstRule.payouts, "payout")}, {main.firstRule.right} of them right. Forecasts get worse with distance, so we cut it to 5 days. The numbers above use the new rule on the same data, so they may flatter it.</p>
          <p><strong>It covers unusual heat, not all dangerous heat.</strong> {name(normalHeat.town)} passed {normalHeat.above / 100}°C on {normalHeat.days} of {normalHeat.of} summer days and the rule never paid, because that is normal there.</p>
          <p><strong>These are not {main.heatwaves.length} separate proofs.</strong> Many of the towns share the same weather.</p>
          <p><strong>The real highs come from a weather record</strong> built from many measurements, not from a thermometer in each town.</p>
        </div>
      </section>

      <section className={styles.group}>
        <div className={styles.intro}>
          <h2>Then we tried {fresh.towns.length} new towns</h2>
          <p>We picked {listOf(fresh.towns)} before looking at their data, and did not change the rule. It paid {count(fresh.payouts.length, "time")} and was right {count(freshGroups.right.length, "time")}. There was {count(fresh.heatwaves.length, "heatwave")}, and {freshGroups.before.length} was paid before it began. That is far too little to prove anything.</p>
          {quietTowns.length > 0 && <p>{listOf(quietTowns)} had no heatwave and no payout, so we do not know yet how the rule does there.</p>}
        </div>
        <ol className={styles.scenes} style={columns(fresh.payouts.length)}>{fresh.payouts.map((payout) => <PayoutScene key={`${payout.town}${payout.firstDay}`} {...payout} />)}</ol>
      </section>

      <section className={styles.group}>
        <div className={styles.intro}>
          <h2>Then {south.towns.length} more, named before we looked</h2>
          <p>On 29 December 2026 we published the names of {listOf(south.towns)}, and only then opened their data. The rule paid {count(south.payouts.length, "time")} and was right {count(southGroups.right.length, "time")}. There were {count(south.heatwaves.length, "heatwave")}: {southGroups.before.length} paid before they began, {southGroups.never.length} never paid.</p>
          <p><strong>On all {fresh.towns.length + south.towns.length} new towns together, it was right {freshGroups.right.length + southGroups.right.length} times out of {fresh.payouts.length + south.payouts.length}.</strong> That is worse than in the first test, and a fairer guide to what to expect.</p>
        </div>
        <ol className={styles.scenes} style={columns(south.payouts.length + southGroups.never.length)}>
          {south.payouts.map((payout) => <PayoutScene key={`${payout.town}${payout.firstDay}`} {...payout} />)}
          {southGroups.never.map((wave) => <WaveScene key={`${wave.town}${wave.firstDay}`} {...wave} missed />)}
        </ol>
      </section>

      <section className={styles.tables}>
        <p>A day exactly at the limit does not count as unusually hot. It has to be above.</p>
        <details>
          <summary>Every payout in numbers</summary>
          <PayoutTable payouts={[...main.payouts, ...fresh.payouts, ...south.payouts]} />
        </details>
        <details>
          <summary>Every heatwave in numbers</summary>
          <WaveTable waves={[...main.heatwaves, ...fresh.heatwaves, ...south.heatwaves]} />
        </details>
      </section>

      <footer className={styles.foot}>
        <p><a href="https://www.zeussubnet.com/">Powered by Zeus</a>. Forecasts: <a href="https://huggingface.co/datasets/orpheus-zeus/Zeus-API-forecasts">Zeus API forecasts archive</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. We turned them into daily highs, and share ours under the same licence.</p>
        <p>Real temperatures: ERA5 from the Copernicus Climate Change Service, through <a href="https://open-meteo.com/">Open-Meteo</a>, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
        <p>The results on this page are read directly from the output of our test. None is typed in by hand. You can <a href="https://github.com/EcstaceeLOR/Heatpay/tree/main/heatwave-test">run the test yourself</a>.</p>
      </footer>
    </main>
  );
}

function Tally({ icon, number, children }: { icon: "up" | "down" | "before" | "after" | "never"; number: number; children: ReactNode }) {
  const sun = icon === "up" || icon === "down";
  return (
    <div className={styles.tally}>
      <p><strong>{number}</strong> {children}</p>
      <div aria-hidden="true">
        {Array.from({ length: number }, (_, i) => sun ? <i key={i} className={styles.sun} data-up={icon === "up"} /> : <House key={i} paid={icon as Heatwave["paid"]} />)}
      </div>
    </div>
  );
}

/** A filled house had its money in time, a half-filled one late, and an empty one never. */
function House({ paid }: { paid: Heatwave["paid"] }) {
  const outline = "M3 14 L16 3 L29 14 V29 H3 Z";
  return (
    <svg viewBox="0 0 32 32" width="32" height="32">
      {paid === "before" && <path d={outline} fill="var(--shade)" />}
      {paid === "after" && <path d="M3 17 H29 V29 H3 Z" fill="var(--warm)" />}
      <path d={outline} fill="none" stroke={paid === "before" ? "var(--shade)" : "var(--maroon)"} strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}

type SceneProps = { town: TestTown; first: number; verdict: string; real: number[]; limit: number[]; forecast?: number[] };

/** Days as suns above or below the town's limit, which is drawn as the horizon. */
function Scene({ town, first, verdict, real, limit, forecast }: SceneProps) {
  const hottest = real.indexOf(Math.max(...real));
  const at = (gap: number) => ({ "--at": `${heightOf(gap)}%` }) as CSSProperties;
  return (
    <li className={styles.scene}>
      <div>
        <h3>{name(town)}</h3>
        <p>{dates(first, first + real.length - 1)}</p>
        <p><strong>{verdict}</strong></p>
      </div>
      <ol className={styles.sky} style={at(0)}>
        {real.map((high, i) => {
          const gap = high - limit[i]!;
          return (
            <li key={i}>
              {forecast && <i className={styles.ring} style={at(forecast[i]! - limit[i]!)} />}
              <i className={styles.sun} data-up={gap > 0} style={at(gap)} />
              {isOffScale(gap) && <span className={styles.offScale} style={at(gap)}>{degrees(-gap)} below</span>}
              <span className={styles.tip}>
                <b>{shortDate(first + i)}</b>
                <span>Real high {degrees(high)}</span>
                {forecast && <span>Forecast {degrees(forecast[i]!)}</span>}
                <span>Limit {degrees(limit[i]!)}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <ol className={styles.highs}>
        {real.map((high, i) => <li key={i}>{(forecast || i === hottest) && degrees(high)}</li>)}
      </ol>
    </li>
  );
}

const PayoutScene = (payout: Payout) => (
  <Scene town={payout.town} first={payout.firstDay} verdict={`${hotDays(payout)} of 3 days hot`} real={payout.real} limit={payout.limit} forecast={payout.forecast} />
);

const WaveScene = ({ town, firstDay, real, limit, missed }: Heatwave & { missed?: boolean }) => (
  <Scene town={town} first={firstDay} verdict={`${missed ? "Missed: " : ""}${count(real.length, "hot day")}`} real={real} limit={limit} />
);

function PayoutTable({ payouts }: { payouts: readonly Payout[] }) {
  return (
    <div className={styles.scroll} tabIndex={0} role="region" aria-label="Every payout in numbers">
      <table>
        <thead><tr><th>Town</th><th>Day</th><th>Forecast made</th><th>Forecast high</th><th>Real high</th><th>Limit</th><th>Unusually hot?</th><th>Payout</th></tr></thead>
        <tbody>
          {payouts.flatMap(({ town, firstDay, forecastDay, forecast, real, limit, right }) => real.map((high, i) => (
            <tr key={`${town}${firstDay + i}`}>
              <td>{name(town)}, {townCountry(town)}</td><td>{longDate(firstDay + i)}</td><td>{shortDate(forecastDay)}</td>
              <td>{degrees(forecast[i]!)}</td><td>{degrees(high)}</td><td>{degrees(limit[i]!)}</td><td>{high > limit[i]! ? "Yes" : "No"}</td><td>{right ? "Right" : "False alarm"}</td>
            </tr>
          )))}
        </tbody>
      </table>
    </div>
  );
}

const PAID = { before: "Before it began", after: "After it began", never: "Never" };

function WaveTable({ waves }: { waves: readonly Heatwave[] }) {
  return (
    <div className={styles.scroll} tabIndex={0} role="region" aria-label="Every heatwave in numbers">
      <table>
        <thead><tr><th>Town</th><th>First day</th><th>Last day</th><th>Hot days</th><th>Hottest day</th><th>Paid</th></tr></thead>
        <tbody>
          {waves.map(({ town, firstDay, lastDay, real, paid }) => (
            <tr key={`${town}${firstDay}`}>
              <td>{name(town)}, {townCountry(town)}</td><td>{longDate(firstDay)}</td><td>{longDate(lastDay)}</td><td>{real.length}</td><td>{degrees(Math.max(...real))}</td><td>{PAID[paid]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
