import data from "../data/results.json" with { type: "json" };
import { countries, getCity, isCityId, type CityId } from "./cities.ts";

/** Towns that were only used to test the rule. Nobody can open a fund for them. */
const TEST_ONLY = {
  maun: ["Maun", "Botswana"], francistown: ["Francistown", "Botswana"], livingstone: ["Livingstone", "Zambia"],
  tete: ["Tete", "Mozambique"], phalaborwa: ["Phalaborwa", "South Africa"], keetmanshoop: ["Keetmanshoop", "Namibia"],
} as const;

export type TestTown = CityId | keyof typeof TEST_ONLY;
export const townName = (town: TestTown): string => (isCityId(town) ? getCity(town).name : TEST_ONLY[town][0]);
export const townCountry = (town: TestTown): string => (isCityId(town) ? countries[town] : TEST_ONLY[town][1]);

/** Written by heatwave-test/export_results.py. Temperatures are in hundredths of a degree. */
export type Payout = {
  town: TestTown;
  forecastDay: number;
  /** The first of the three days the rule paid for. */
  firstDay: number;
  /** At least two of the three days really were unusually hot. */
  right: boolean;
  forecast: number[];
  real: number[];
  limit: number[];
};

export type Heatwave = {
  town: TestTown;
  firstDay: number;
  lastDay: number;
  /** When the rule paid for it: before it began, after it began, or never. */
  paid: "before" | "after" | "never";
  /** The forecast met the rule in time. If it was never paid, the wait after an earlier payout stopped it. */
  forecast: boolean;
  real: number[];
  limit: number[];
};

export type TestResult = {
  towns: TestTown[];
  forecasts: number;
  firstForecast: number;
  lastForecast: number;
  payouts: Payout[];
  heatwaves: Heatwave[];
  /** What the rule paid before it was limited to spells starting 2 to 5 days ahead. */
  firstRule: { payouts: number; right: number };
};

type Results = {
  main: TestResult;
  /** Towns chosen before looking at their data, once the rule was fixed. */
  fresh: TestResult;
  /** The same again, with six towns named in public before their data was opened. */
  south: TestResult;
  normalHeat: { town: CityId; above: number; days: number; of: number };
};

export const results = data as Results;

export function split({ payouts, heatwaves }: TestResult) {
  const waves = (paid: Heatwave["paid"]) => heatwaves.filter((wave) => wave.paid === paid);
  return {
    right: payouts.filter((payout) => payout.right),
    falseAlarms: payouts.filter((payout) => !payout.right),
    before: waves("before"),
    after: waves("after"),
    never: waves("never"),
  };
}

/** Above or below the limit on each day. A day exactly at the limit is not unusually hot. */
export const aboveLimit = (values: readonly number[], limit: readonly number[]) => values.map((value, i) => value - limit[i]!);

/** The furthest any day of these payouts fell short of its limit. */
export function worstShortfall(payouts: readonly Payout[]): number {
  return Math.max(...payouts.flatMap(({ real, limit }) => aboveLimit(real, limit).map((gap) => -gap)));
}

/** One scale for every picture on the page, so they can be compared. Leaves room for the marks at both ends. */
const ROOM = 100;
const gaps = [results.main, results.fresh, results.south].flatMap(({ payouts, heatwaves }) => [
  ...payouts.flatMap(({ forecast, real, limit }) => [...aboveLimit(forecast, limit), ...aboveLimit(real, limit)]),
  ...heatwaves.flatMap(({ real, limit }) => aboveLimit(real, limit)),
]);
/** One stormy day fell far below its limit. Drawing it to scale would flatten everything else. */
const FLOOR = -300;
const lowest = Math.max(Math.min(...gaps), FLOOR) - ROOM;
const highest = Math.max(...gaps) + ROOM;

export const isOffScale = (gap: number) => gap < FLOOR;

/** How high to draw a gap from the limit, as a percentage of the picture. */
export const heightOf = (gap: number) => ((Math.max(gap, FLOOR) - lowest) / (highest - lowest)) * 100;
