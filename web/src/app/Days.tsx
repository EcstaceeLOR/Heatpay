import type { CSSProperties } from "react";
import { degrees, heightScale, shortDate, weekday, type DayColumn } from "@/lib/fundView";
import styles from "./days.module.css";

/** The days ahead, each as tall as its heat. `small` is for a card: short names, and only days with a forecast. */
export function Days({ days, small = false }: { days: DayColumn[]; small?: boolean }) {
  const height = heightScale(days);
  return (
    <ol className={small ? `${styles.days} ${styles.small}` : styles.days}>
      {days.filter(({ high }) => !small || high !== null).map(({ day, high, limit, hot }) => {
        if (high === null) {
          return (
            <li key={day} className={styles.skipped}>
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
          <li key={day} className={styles.day} data-level={level} style={style}>
            <span className={styles.bar} />
            {limit !== null && <span className={styles.limit} />}
            <span className={styles.label}>
              <span className={styles.high}>{degrees(high)}</span>
              <strong>{small ? weekday(day).slice(0, 3) : weekday(day)}</strong>
              <span>{shortDate(day)}</span>
              {!small && <span>{limit === null ? "Outside the fund" : `Limit ${degrees(limit)}`}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
