import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { heatLimits, isCityId } from "./cities";
import { aboveLimit, heightOf, isOffScale, results, split, worstShortfall } from "./results";

const tests = [results.main, results.fresh, results.south];

describe("the results data", () => {
  it("counts a payout as right when at least two of its three days were above the limit", () => {
    for (const { real, limit, right } of tests.flatMap(({ payouts }) => payouts)) {
      expect(real).toHaveLength(3);
      expect(aboveLimit(real, limit).filter((gap) => gap > 0).length >= 2).toBe(right);
    }
  });

  it("only has payouts the rule allows, with the limits the app uses", () => {
    for (const { town, forecastDay, firstDay, forecast, limit } of tests.flatMap(({ payouts }) => payouts)) {
      expect(aboveLimit(forecast, limit).every((gap) => gap > 0)).toBe(true);
      expect([2, 3, 4, 5]).toContain(firstDay - forecastDay);
      if (isCityId(town)) expect(limit).toEqual(heatLimits(town, firstDay, firstDay + 2));
    }
  });

  it("only has heatwaves of three or more days above the limit", () => {
    for (const { firstDay, lastDay, real, limit } of tests.flatMap(({ heatwaves }) => heatwaves)) {
      expect(real).toHaveLength(lastDay - firstDay + 1);
      expect(real.length).toBeGreaterThanOrEqual(3);
      expect(aboveLimit(real, limit).every((gap) => gap > 0)).toBe(true);
    }
  });

  it("has the same payouts as the test of the contract itself", () => {
    const season = JSON.parse(readFileSync("../contracts/test/fixtures/season.json", "utf8")) as Record<string, { paidSpellStarts: number[] }>;
    const contract = Object.entries(season).flatMap(([town, { paidSpellStarts }]) => (paidSpellStarts ?? []).map((day) => `${town.toLowerCase()} ${day}`));
    expect(tests.flatMap(({ payouts }) => payouts.map(({ town, firstDay }) => `${town} ${firstDay}`)).sort()).toEqual(contract.sort());
  });
});

it("puts every payout and heatwave in one group", () => {
  for (const test of tests) {
    const { right, falseAlarms, before, after, never } = split(test);
    expect(right.length + falseAlarms.length).toBe(test.payouts.length);
    expect(before.length + after.length + never.length).toBe(test.heatwaves.length);
  }
});

it("measures from the limit", () => {
  const payout = { ...results.main.payouts[0]!, real: [3600, 3490, 3510], limit: [3500, 3500, 3500] };
  expect(aboveLimit(payout.real, payout.limit)).toEqual([100, -10, 10]);
  expect(worstShortfall([payout])).toBe(10);
  expect(heightOf(-50)).toBeLessThan(heightOf(0));
  expect(heightOf(0)).toBeLessThan(heightOf(50));
  expect(isOffScale(-750)).toBe(true);
  expect(heightOf(-750)).toBeGreaterThan(0);
});
