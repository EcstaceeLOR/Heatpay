"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import styles from "./replay.module.css";

export type Column = {
  day: number;
  date: string;
  /** Heights as a share of the picture. The forecasts are null on days they say nothing about. */
  real: number;
  hot: boolean;
  forecasts: ({ height: number; hot: boolean } | null)[];
};

export type Moment = {
  /** Seconds after the fund was locked. */
  at: number;
  title: string;
  text: string;
  /** The day on the replay's calendar. */
  today: number;
  /** Which forecast is on screen, if any. */
  forecast: number | null;
  paid: boolean;
};

type Props = {
  /** Says that this is a replay, and stays in the picture while it plays. */
  label: string;
  columns: Column[];
  horizon: number;
  /** The run, in order, then the ending that shows what really happened. */
  moments: Moment[];
  ending: Omit<Moment, "at">;
  paidFor: { from: number; to: number; label: string };
  heatwave: { from: number; to: number; label: string };
};

/** How long the last moment stays before the real weather is shown. */
const LAST_MOMENT = 6;

/** The heatwave as a horizon. It opens finished; the button plays the recorded run at its true speed. */
export function Player({ label, columns, horizon, moments, ending, paidFor, heatwave }: Props) {
  /** Seconds into the run, or null when it is not playing. */
  const [clock, setClock] = useState<number | null>(null);
  const player = useRef<HTMLDivElement>(null);
  const playing = clock !== null;
  const length = moments.at(-1)!.at;

  useEffect(() => {
    if (!playing) return;
    const started = Date.now();
    const timer = setInterval(() => {
      const seconds = Math.floor((Date.now() - started) / 1000);
      setClock(seconds < length + LAST_MOMENT ? seconds : null);
    }, 250);
    return () => clearInterval(timer);
  }, [playing, length]);

  function play() {
    setClock(0);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    player.current?.scrollIntoView({ behavior: still ? "auto" : "smooth" });
  }

  const now = playing ? moments.findLast(({ at }) => at <= clock)! : ending;
  const at = (height: number) => ({ "--at": `${height}%` }) as CSSProperties;
  const across = ({ from, to }: { from: number; to: number }) => ({ gridColumn: `${from + 1} / ${to + 2}` });

  return (
    <div className={styles.player} ref={player} style={{ "--days": columns.length } as CSSProperties}>
      <strong className={styles.label}>{label}</strong>
      <ol className={styles.sky} style={at(horizon)} aria-hidden="true">
        {columns.map(({ day, real, hot, forecasts }) => {
          const ring = now.forecast === null ? null : forecasts[now.forecast];
          return (
            <li key={day} data-today={playing && day === now.today}>
              <i className={styles.ring} data-shown={Boolean(ring)} data-hot={ring?.hot} style={at(ring?.height ?? horizon)} />
              <i className={styles.sun} data-up={hot} data-shown={!playing} style={at(playing ? 0 : real)} />
              {day === ending.today && (
                <svg className={styles.house} data-shown={now.paid} style={at(horizon)} viewBox="0 0 32 32"><path d="M3 14 L16 3 L29 14 V29 H3 Z" /></svg>
              )}
            </li>
          );
        })}
      </ol>
      <div className={styles.ground} aria-hidden="true">
        {columns.map(({ day, date }, i) => <span key={day} style={{ gridColumn: i + 1 }} data-today={playing && day === now.today}>{date}</span>)}
        <b className={styles.paidFor} data-shown={now.paid} style={across(paidFor)}>{paidFor.label}</b>
        <b className={styles.heatwave} data-shown={!playing} style={across(heatwave)}>{heatwave.label}</b>
      </div>
      <div className={styles.caption}>
        <div aria-live="polite">
          <h2>{now.title}</h2>
          <p>{now.text}</p>
        </div>
        <div className={styles.controls}>
          <button type="button" onClick={playing ? () => setClock(null) : play}>{playing ? "Skip to the end" : `Play the ${length} seconds`}</button>
          <p>{playing ? <><strong>{Math.min(clock, length)}</strong> of {length} seconds</> : "At the speed it really ran"}</p>
        </div>
      </div>
    </div>
  );
}
