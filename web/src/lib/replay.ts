import type { CityId } from "./cities.ts";
import event from "../data/replay.json" with { type: "json" };
import recorded from "../data/replay-run.json" with { type: "json" };

type Forecast = { day: number; file: string; highs: number[] };

/** A past heatwave, written by heatwave-test/export_replay.py. Temperatures are hundredths of a degree. */
export const replay = event as {
  town: CityId;
  paidOn: number;
  /** First of the three days the payout was for. */
  firstPaidDay: number;
  /** When the real heatwave began and ended. */
  began: number;
  ended: number;
  forecasts: Forecast[];
  days: { day: number; real: number; limit: number }[];
};

/** One run of that heatwave on the test network, written by `npm run replay -- --save`. */
export const run = recorded as {
  contract: string;
  fund: number;
  workers: number;
  /** For each worker, in the token's smallest unit. */
  amount: number;
  steps: { step: "locked" | "forecast" | "unlocked" | "paid"; hash: string; time: number }[];
};

export const LAST_PAID_DAY = replay.firstPaidDay + 2;

/** The contract keeps the highs from 2 to 7 days after a forecast. Only the days on the page are returned. */
export function forecastDays({ day, highs }: Forecast) {
  return highs.flatMap((high, i) => {
    const shown = replay.days.find((column) => column.day === day + 2 + i);
    return shown ? [{ day: shown.day, high, limit: shown.limit, hot: high > shown.limit }] : [];
  });
}

/** Seconds from locking the fund to each step, by the network's own clock. */
export const secondsOf = run.steps.map(({ time }) => time - run.steps[0]!.time);
