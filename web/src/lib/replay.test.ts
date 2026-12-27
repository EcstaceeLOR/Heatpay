import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { heatLimits } from "./cities";
import { forecastDays, LAST_PAID_DAY, replay, run, secondsOf } from "./replay";
import { results } from "./results";

const [early, late] = replay.forecasts;

it("tells the same story as the results page", () => {
  const payout = results.main.payouts.find(({ town, forecastDay }) => town === replay.town && forecastDay === replay.paidOn)!;
  const wave = results.main.heatwaves.find(({ town, firstDay }) => town === replay.town && firstDay === replay.began)!;
  expect([payout.firstDay, payout.right]).toEqual([replay.firstPaidDay, true]);
  expect([wave.lastDay, wave.paid]).toEqual([replay.ended, "before"]);
});

it("uses the limits the app uses", () => {
  expect(replay.days.map(({ limit }) => limit)).toEqual(heatLimits(replay.town, replay.days[0]!.day, replay.days.at(-1)!.day));
});

it("does not meet the rule on the first day, and does on the second", () => {
  expect(early!.day + 1).toBe(late!.day);
  expect(late!.day).toBe(replay.paidOn);
  const hot = (forecast: typeof early) => forecastDays(forecast!).filter((column) => column.hot).map(({ day }) => day);
  expect(hot(early)).toHaveLength(2);
  expect(hot(late).slice(0, 3)).toEqual([replay.firstPaidDay, replay.firstPaidDay + 1, LAST_PAID_DAY]);
});

it("shows a complete run on the replay contract, in under two minutes", () => {
  const { ReplayHeatPay } = JSON.parse(readFileSync("../deployments.json", "utf8"))["945"];
  expect(run.contract).toBe(ReplayHeatPay.address);
  expect(run.steps.map(({ step }) => step)).toEqual(["locked", "forecast", "forecast", "unlocked", "paid"]);
  expect(new Set(run.steps.map(({ hash }) => hash)).size).toBe(run.steps.length);
  expect([...secondsOf].sort((a, b) => a - b)).toEqual(secondsOf);
  expect(secondsOf.at(-1)).toBeLessThan(120);
});
