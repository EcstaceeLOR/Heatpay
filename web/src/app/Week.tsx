import { degrees, heatLevel, heightScale, shortDate, weekday, type FundReading, type FundView } from "@/lib/fundView";
import { Day } from "./Day";
import styles from "./week.module.css";

const NOTICE = ["", "", "two", "three", "four", "five"];

/** Today and the week ahead in a fund's town. */
export function Week({ fund, view }: { fund: FundReading; view: FundView }) {
  const { payout, days } = view;
  const height = heightScale(days);
  const done = payout?.workersDone ?? 0;
  const finished = payout !== null && done >= fund.workers;
  const notice = finished && payout.forecastDay ? NOTICE[payout.spellStart - payout.forecastDay] : null;
  const highToday = fund.soon?.today ?? null;
  return (
    <div className={styles.week}>
      <div className={styles.today} data-paid={finished}>
        <p>
          <strong>Today</strong><br />{weekday(fund.today)} {shortDate(fund.today)}
          {highToday !== null && <><br />{degrees(highToday)} expected</>}
        </p>
        <p>
          <span className={styles.count}>{done}</span>
          {notice && done === fund.workers ? `workers paid, ${notice} days before the heat` : `of ${fund.workers} workers ${payout ? "paid" : "paid. None due"}`}
        </p>
      </div>
      {days.length > 0 ? (
        <ol className={styles.days}>
          {days.map((column) => {
            const { day, high, limit } = column;
            const text = { name: weekday(day), date: shortDate(day) };
            return high === null ? (
              <Day key={day} {...text} note="Payments need 2 days' notice" />
            ) : (
              <Day
                key={day}
                {...text}
                note={limit === null ? "Outside the fund" : `Limit ${degrees(limit)}`}
                bar={{ high: degrees(high), height: height(high), limit: limit === null ? null : height(limit), level: heatLevel(column) }}
              />
            );
          })}
        </ol>
      ) : (
        <p className={styles.emptyWeek}>The coming days appear here when the next forecast arrives.</p>
      )}
    </div>
  );
}
