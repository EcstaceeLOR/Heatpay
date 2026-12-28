import { formatUnits, type Address } from "viem";
import type { CityId } from "./cities.ts";

/** Days between a forecast and the first daily high the contract keeps from it. */
const FIRST_DAY_AHEAD = 2;
const HOT_DAYS = 3;

/** A fund as read from the contract. Days are days since 1970, temperatures hundredths of a degree. */
export type FundReading = {
  id: number;
  /** The wallet that opened the fund, and the only one that can take back unused money. */
  organisation: Address;
  /** Null for a made-up town. */
  cityId: CityId | null;
  /** Null for a made-up town, whose forecasts are made up too. */
  cityName: string | null;
  today: number;
  status: "draft" | "active";
  startDay: number;
  endDay: number;
  amountPerWorker: bigint;
  balance: bigint;
  workers: number;
  limits: readonly number[];
  forecast: { day: number; highs: readonly number[] } | null;
  /** Highs for today and tomorrow. The newest forecast starts later, so these come from earlier mornings. */
  soon?: { today: number | null; tomorrow: number | null };
  /** First day of a hot spell that can be paid for now, or null. */
  spellToPay: number | null;
  payouts: { number: number; forecastDay?: number; spellStart: number; workersDone: number; owed: bigint }[];
};

export type FundState = "draft" | "due" | "short" | "paying" | "paid" | "ended" | "waiting" | "calm";

export type DayColumn = { day: number; high: number | null; limit: number | null; hot: boolean };

export type FundView = {
  state: FundState;
  headline: string;
  /** The payout the screen is about: one still being paid, or one whose hot days are not over. */
  payout: { number: number; forecastDay?: number; spellStart: number; workersDone: number } | null;
  days: DayColumn[];
  sent: bigint;
  /** Promised to workers in a payout but not handed over yet. */
  promised: bigint;
  left: bigint;
};

export function viewFund(fund: FundReading): FundView {
  const { today, forecast, payouts, workers } = fund;
  const unfinished = payouts.find((payout) => payout.workersDone < workers);
  const current = payouts.findLast((payout) => payout.spellStart + HOT_DAYS > today);
  const payout = unfinished ?? current ?? null;
  const cost = fund.amountPerWorker * BigInt(workers);

  let sent = 0n;
  let promised = 0n;
  for (const { owed, workersDone } of payouts) {
    const done = fund.amountPerWorker * BigInt(workersDone);
    sent += done;
    promised += owed - done;
  }

  const state: FundState =
    fund.status === "draft" ? "draft"
    : unfinished ? "paying"
    : fund.spellToPay !== null ? (fund.balance < cost ? "short" : "due")
    : current ? "paid"
    : today > fund.endDay ? "ended"
    : forecast === null || forecast.day < today ? "waiting"
    : "calm";

  return { state, headline: headline(fund, state, payout?.spellStart), payout, days: comingDays(fund), sent, promised, left: fund.balance };
}

function headline(fund: FundReading, state: FundState, paidSpell?: number): string {
  const { spellToPay, today } = fund;
  const cityName = townName(fund);
  const heat = (start: number) => (start > today ? `Unusual heat from ${weekday(start)}.` : `Unusual heat in ${cityName}.`);
  switch (state) {
    case "draft": return "This fund is not locked yet";
    case "due": return `${heat(spellToPay!)} The money is unlocked.`;
    case "short": return `${heat(spellToPay!)} The fund is short of money.`;
    case "paying": return `${heat(paidSpell!)} Workers are being paid.`;
    case "paid": return `${heat(paidSpell!)} Everyone was paid.`;
    case "ended": return `The ${cityName} fund has ended`;
    case "waiting": return `Waiting for today's forecast for ${cityName}`;
    case "calm": return `No unusual hot spell coming in ${cityName}`;
  }
}

export const townName = ({ cityName }: Pick<FundReading, "cityName">) => cityName ?? "Test Town";

/**
 * The days to look for warnings about: the paid hot spell, or any hot days ahead, or the whole
 * forecast when it has none. Null when there is no forecast for today to compare with.
 */
export function daysToCompare({ today, forecast, limits, startDay }: FundReading, { payout, days }: FundView) {
  const range = (firstDay: number, lastDay: number, heatExpected: boolean) => {
    const limit = limits[firstDay - startDay];
    return limit === undefined ? null : { firstDay, lastDay, heatExpected, limit };
  };
  if (payout && payout.spellStart + HOT_DAYS > today) return range(payout.spellStart, payout.spellStart + HOT_DAYS - 1, true);
  if (forecast?.day !== today) return null;
  const known = days.filter(({ day, high, limit }) => day >= today + FIRST_DAY_AHEAD && high !== null && limit !== null);
  const hot = known.filter((column) => column.hot);
  const chosen = hot.length > 0 ? hot : known;
  return chosen.length > 0 ? range(chosen[0]!.day, chosen.at(-1)!.day, hot.length > 0) : null;
}

/** Every day from tomorrow to the end of the forecast. A day we have no forecast for has a null high. */
function comingDays({ today, forecast, soon, limits, startDay }: FundReading): DayColumn[] {
  if (!forecast) return [];
  const first = forecast.day + FIRST_DAY_AHEAD;
  const columns: DayColumn[] = [];
  for (let day = today + 1; day < first + forecast.highs.length; day++) {
    const high = forecast.highs[day - first] ?? (day === today + 1 ? soon?.tomorrow : null) ?? null;
    const limit = limits[day - startDay] ?? null;
    columns.push({ day, high, limit, hot: high !== null && limit !== null && high > limit });
  }
  return columns;
}

/** How tall each value is drawn, as a share of the chart. The lowest still leaves room for its label. */
export function heightScale(days: DayColumn[]): (value: number) => number {
  const values = days.flatMap(({ high, limit }) => [high, limit]).filter((value) => value !== null);
  const low = Math.min(...values);
  const range = Math.max(...values) - low || 1;
  return (value) => Math.round((0.32 + (0.62 * (value - low)) / range) * 1000) / 10;
}

export type HeatLevel = 0 | 1 | 2 | 3;

/** How dark a day is drawn: 0 is not unusual, and 1 to 3 grow with the heat above the limit. */
export function heatLevel({ high, limit, hot }: DayColumn): HeatLevel {
  if (!hot || high === null || limit === null) return 0;
  const over = high - limit;
  return over >= 250 ? 3 : over >= 75 ? 2 : 1;
}

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" });
  return (day: number) => formatter.format(day * 86_400_000);
};
export const weekday = format({ weekday: "long" });
export const shortDate = format({ day: "numeric", month: "short" });
export const longDate = format({ day: "numeric", month: "long", year: "numeric" });

export const degrees = (hundredths: number) => `${(hundredths / 100).toFixed(1)}°`;

/** Test dollars have 6 decimals. */
export const dollars = (amount: bigint) => Number(formatUnits(amount, 6)).toLocaleString("en", { maximumFractionDigits: 2 });
