import type { CSSProperties } from "react";
import type { HeatLevel } from "@/lib/fundView";
import styles from "./week.module.css";

type Props = {
  name: string;
  date: string;
  note?: string;
  /** Heights are a share of the picture. Without a bar, the day only shows its name and note. */
  bar?: { high: string; height: number; limit: number | null; level: HeatLevel };
};

/** One day of the week ahead: a block as tall as its heat, with the town's limit as a dashed line. */
export function Day({ name, date, note, bar }: Props) {
  const words = (
    <>
      <strong>{name}</strong>
      <span>{date}</span>
      {note && <span>{note}</span>}
    </>
  );
  if (!bar) return <li className={styles.skipped}>{words}</li>;
  const style = { "--high": `${bar.height}%`, "--limit": bar.limit === null ? undefined : `${bar.limit}%` } as CSSProperties;
  return (
    <li className={styles.day} data-level={bar.level} style={style}>
      <span className={styles.bar} />
      {bar.limit !== null && <span className={styles.limit} />}
      <span className={styles.label}>
        <span className={styles.high}>{bar.high}</span>
        {words}
      </span>
    </li>
  );
}
