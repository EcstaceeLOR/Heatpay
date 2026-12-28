import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cityIds, cityKey, getCity, heatLimits, isCityId, type CityId } from "./cities";
import { dayNumber, dayOfYear, isoDay } from "./days";

type Season = { cities: string[] } & Record<string, { startDay: number; endDay: number; limits: number[] }>;
const season = JSON.parse(readFileSync(new URL("../../../contracts/test/fixtures/season.json", import.meta.url), "utf8")) as Season;
const day = (date: string) => dayNumber(new Date(`${date}T00:00:00Z`));

describe("days", () => {
  it("counts like the contract", () => {
    expect(dayNumber(new Date("1970-01-02T23:59:59Z"))).toBe(1);
    expect(isoDay(day("2026-08-21"))).toBe("2026-08-21");
  });

  it("finds the day of the year, leap years included", () => {
    expect(dayOfYear(day("2026-01-01"))).toBe(1);
    expect(dayOfYear(day("2027-03-01"))).toBe(60);
    expect(dayOfYear(day("2028-03-01"))).toBe(61);
    expect(dayOfYear(day("2028-12-31"))).toBe(366);
  });
});

describe("heat limits", () => {
  it("match the forecast test for every city and day", () => {
    // Some towns were only used to test the rule, and are not in the app.
    const tested = season.cities.filter((name) => isCityId(name.toLowerCase()));
    expect(tested.map((name) => name.toLowerCase()).sort()).toEqual([...cityIds].sort());
    for (const name of tested) {
      const id = name.toLowerCase() as CityId;
      const { startDay, endDay, limits } = season[name]!;
      expect(heatLimits(id, startDay, endDay), name).toEqual(limits);
    }
  });

  it("cover every day of the year and are never below 35C", () => {
    for (const id of cityIds) {
      const { limits } = getCity(id);
      expect(limits).toHaveLength(366);
      expect(limits.every((l) => Number.isInteger(l) && l >= 3500 && l <= 6000), id).toBe(true);
    }
  });

  it("run across New Year and a leap day", () => {
    const { limits } = getCity("kano");
    expect(heatLimits("kano", day("2027-12-31"), day("2028-01-01"))).toEqual([limits[364], limits[0]]);
    expect(heatLimits("kano", day("2028-01-01"), day("2028-12-31"))).toEqual(limits);
  });
});

describe("city names", () => {
  it("rejects unknown cities, including built-in object names", () => {
    expect(isCityId("paris")).toBe(false);
    expect(isCityId("toString")).toBe(false);
  });

  it("gives the contract a 32-byte name", () => {
    expect(cityKey("tunis")).toBe(`0x${"74756e6973".padEnd(64, "0")}`);
  });
});
