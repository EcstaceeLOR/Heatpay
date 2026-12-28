import { describe, expect, it } from "vitest";
import { cityIds, heatLimits } from "./cities";
import { townToShow, viewTown } from "./towns";

const TODAY = 20_815;
const limits = heatLimits("beitbridge", TODAY + 2, TODAY + 7);
/** Highs this far above or below the limit, for days 2 to 7 of a forecast. */
const forecast = (day: number, gaps: number[]) => ({ day, highs: gaps.map((gap, i) => heatLimits("beitbridge", day + 2 + i, day + 2 + i)[0]! + gap) });
const view = (gaps: number[], day = TODAY) => viewTown("beitbridge", { today: TODAY, forecasts: { beitbridge: forecast(day, gaps) } });

describe("viewTown", () => {
  it("finds three unusual days in a row, 2 to 5 days ahead", () => {
    expect(view([10, 10, 10, -50, -50, -50]).spell).toBe(TODAY + 2);
    expect(view([-50, -50, -50, 10, 10, 10]).spell).toBe(TODAY + 5);
    expect(view([10, 10, 0, 10, 10, -50]).spell).toBeNull(); // exactly at the limit does not count
  });

  it("only shows days still to come from an older forecast", () => {
    const old = view([10, 10, 10, -50, -50, -50], TODAY - 2);
    expect(old.spell).toBeNull();
    expect(old.days.map(({ day }) => day - TODAY)).toEqual([1, 2, 3, 4, 5]);
    expect(view([10, 10, 10, 10, 10, 10], TODAY - 9)).toMatchObject({ forecastDay: null, days: [] });
  });

  it("works for a town without any forecast", () => {
    expect(viewTown("kano", { today: TODAY, forecasts: {} })).toMatchObject({ forecastDay: null, spell: null, days: [], name: "Kano" });
    expect(limits).toHaveLength(6);
  });
});

it("shows a town with unusual heat first", () => {
  const empty = { today: TODAY, forecasts: {}, funds: [], paid: { payments: 0, dollars: 0 } };
  expect(townToShow(empty, cityIds, "beitbridge")).toBe("beitbridge");
  const calm = { ...empty, forecasts: { upington: { day: TODAY, highs: [2000, 2000, 2000, 2000, 2000, 2000] } } };
  expect(townToShow(calm, cityIds, "beitbridge")).toBe("upington");
  const hot = { ...calm, forecasts: { ...calm.forecasts, kano: { day: TODAY, highs: [5000, 5000, 5000, 5000, 5000, 5000] } } };
  expect(townToShow(hot, cityIds, "beitbridge")).toBe("kano");
});
