import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AutoRefresh } from "@/app/AutoRefresh";
import { Brand } from "@/app/Brand";
import { Days } from "@/app/Days";
import { TownMenu } from "@/app/TownMenu";
import { countries, getCity, heatLimits, isCityId, type CityId } from "@/lib/cities";
import { dayNumber } from "@/lib/days";
import { degrees, longDate, shortDate, weekday } from "@/lib/fundView";
import { readTowns } from "@/lib/readTowns";
import { viewTown, type TownView, type Towns } from "@/lib/towns";
import styles from "./town.module.css";

type Props = { params: Promise<{ town: string }> };

async function townIn({ params }: Props): Promise<CityId> {
  const { town } = await params;
  return isCityId(town) ? town : notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { name } = getCity(await townIn(props));
  return { title: `${name} heat watch`, description: `The days ahead in ${name}, beside what counts as unusual heat there.` };
}

export default async function TownPage(props: Props) {
  const id = await townIn(props);
  await connection();
  const towns = await readTowns();
  const today = towns?.today ?? dayNumber(new Date());
  const view = towns && viewTown(id, towns);
  const { name } = getCity(id);
  return (
    <main className={styles.page}>
      <AutoRefresh seconds={300} />
      <header className={styles.top}>
        <Brand />
        <TownMenu current={id} atRight />
      </header>
      <div className={styles.head}>
        <h1>{view?.headline ?? `We could not read ${name}'s forecast just now`}</h1>
        <p>{view ? explain(view, today) : "The network did not answer. This page tries again by itself."}</p>
      </div>

      <div className={styles.week}>
        <div className={styles.today}>
          <p><strong>Today</strong><br />{weekday(today)} {shortDate(today)}</p>
          <p>Unusual above<span className={styles.limit}>{degrees(heatLimits(id, today, today)[0]!)}</span>in {name}, {countries[id]}, at this time of year</p>
        </div>
        {view && view.days.length > 0 ? <Days days={view.days} /> : (
          <p className={styles.empty}>{name}&apos;s chart appears here when its next forecast arrives. We read the forecasts once a day, early in the morning.</p>
        )}
      </div>

      <section className={styles.funds}>
        <Funds towns={towns} id={id} name={name} />
        <Link className={styles.button} href={`/start?town=${id}`}>Start a fund in {name}</Link>
      </section>

      <section className={styles.details}>
        <div>
          <h2>How to read the chart</h2>
          <p>Each block is the highest temperature forecast for that day. The dashed line is what counts as unusual heat in {name} on that date. It is never below 35°C.</p>
        </div>
        <div>
          <h2>When money goes out</h2>
          <p>Three days in a row must be above the line, starting 2 to 5 days after the forecast. Then every fund watching {name} pays its workers. <Link href="/results">See how often this rule was right</Link>.</p>
        </div>
      </section>

      <footer className={styles.foot}>
        <p><a href="https://www.zeussubnet.com/">Powered by Zeus</a> weather forecasts. This covers unusual heat, not all dangerous heat. A normal hot day can still harm people.</p>
      </footer>
    </main>
  );
}

function explain({ forecastDay, spell }: TownView, today: number): string {
  if (forecastDay === null) return "No recent forecast has been read for this town yet.";
  const source = forecastDay === today ? "This is from today's forecast." : `This is from the forecast of ${longDate(forecastDay)}.`;
  return spell === null ? `${source} There are not three unusual days in a row that the rule would pay for.` : `${source} Three days in a row are above the limit, so the rule pays.`;
}

function Funds({ towns, id, name }: { towns: Towns | null; id: CityId; name: string }) {
  const here = towns?.funds.filter(({ city }) => city === id) ?? [];
  if (here.length === 0) return <h2>{towns ? `No fund is watching ${name} yet` : `Funds in ${name}`}</h2>;
  return (
    <div>
      <h2>{here.length === 1 ? "1 fund is" : `${here.length} funds are`} watching {name}</h2>
      <ul>
        {here.map((fund) => (
          <li key={fund.id}><Link href={`/funds/${fund.id}`}>Fund {fund.id}</Link> for {fund.workers} {fund.workers === 1 ? "worker" : "workers"}, until {longDate(fund.endDay)}</li>
        ))}
      </ul>
    </div>
  );
}
