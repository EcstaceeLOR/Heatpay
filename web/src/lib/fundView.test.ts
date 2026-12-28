import { describe, expect, it } from "vitest";
import { daysToCompare, dollars, heatLevel, heightScale, viewFund, weekday, type FundReading } from "./fundView";

const MON_28_DEC = Date.UTC(2026, 11, 28) / 86_400_000;
const TEN = 10_000_000n;

/** The real Beitbridge fund on 28 December 2026, with the real highs forecast a day earlier. */
const fund: FundReading = {
  id: 2, organisation: "0x000000000000000000000000000000000000a11c", cityId: "beitbridge", cityName: "Beitbridge", today: MON_28_DEC, status: "active", startDay: MON_28_DEC - 1, endDay: MON_28_DEC + 29,
  amountPerWorker: TEN, balance: 400_000_000n, workers: 20,
  limits: [3940, 3940, 3940, 3920, 3920, 3920, ...Array<number>(25).fill(3900)],
  forecast: { day: MON_28_DEC, highs: [3985, 4035, 4210, 2910, 2810, 2900] },
  spellToPay: null, payouts: [],
};
const payout = (workersDone: number, spellStart = MON_28_DEC + 2) => ({ number: 1, spellStart, workersDone, owed: TEN * 20n });

describe("viewFund", () => {
  it("shows a gap for tomorrow, then the six forecast days against their own limits", () => {
    const { days } = viewFund(fund);
    expect(days.map(({ high }) => high)).toEqual([null, 3985, 4035, 4210, 2910, 2810, 2900]);
    expect(days.map(({ hot }) => hot)).toEqual([false, true, true, true, false, false, false]);
    expect(weekday(days[1]!.day)).toBe("Wednesday");
  });

  it("fills tomorrow from yesterday's forecast, and darkens days by how far they pass the limit", () => {
    const { days } = viewFund({ ...fund, soon: { today: 3600, tomorrow: 3950 } });
    expect(days.map(({ high }) => high)).toEqual([3950, 3985, 4035, 4210, 2910, 2810, 2900]);
    expect(days.map(heatLevel)).toEqual([1, 1, 2, 3, 0, 0, 0]);
  });

  it("does not call a day hot when it only equals the limit, or is outside the fund", () => {
    const { days } = viewFund({ ...fund, limits: [0, 0, 0, 3985], forecast: { day: MON_28_DEC, highs: [3985, 4500, 4500, 0, 0, 0] } });
    expect(days.some(({ hot }) => hot)).toBe(false);
  });

  it("leaves out days that are already here when the forecast is old", () => {
    const { state, days } = viewFund({ ...fund, forecast: { ...fund.forecast!, day: MON_28_DEC - 3 } });
    expect(state).toBe("waiting");
    expect(days.map(({ day }) => day - MON_28_DEC)).toEqual([1, 2, 3, 4]);
  });

  it.each<[string, Partial<FundReading>, string]>([
    ["draft", { status: "draft" }, "This fund is not locked yet"],
    ["calm", {}, "No unusual hot spell coming in Beitbridge"],
    ["waiting", { forecast: null }, "Waiting for today's forecast for Beitbridge"],
    ["due", { spellToPay: MON_28_DEC + 2 }, "Unusual heat from Wednesday. The money is unlocked."],
    ["short", { spellToPay: MON_28_DEC + 2, balance: 199_999_999n }, "Unusual heat from Wednesday. The fund is short of money."],
    ["paying", { payouts: [payout(7)] }, "Unusual heat from Wednesday. Workers are being paid."],
    ["paid", { payouts: [payout(20)] }, "Unusual heat from Wednesday. Everyone was paid."],
    ["paid", { payouts: [payout(20, MON_28_DEC - 2)] }, "Unusual heat in Beitbridge. Everyone was paid."],
    ["calm", { payouts: [payout(20, MON_28_DEC - 3)] }, "No unusual hot spell coming in Beitbridge"],
    ["ended", { endDay: MON_28_DEC - 1 }, "The Beitbridge fund has ended"],
    ["paying", { endDay: MON_28_DEC - 1, payouts: [payout(7, MON_28_DEC - 9)] }, "Unusual heat in Beitbridge. Workers are being paid."],
  ])("is %s", (state, change, headline) => {
    expect(viewFund({ ...fund, ...change })).toMatchObject({ state, headline });
  });

  it("splits the money into sent, promised and left", () => {
    const { sent, promised, left } = viewFund({ ...fund, balance: 200_000_000n, payouts: [payout(7)] });
    expect([sent, promised, left].map(dollars)).toEqual(["70", "130", "200"]);
  });
});

it("gives a made-up town a name that says so", () => {
  expect(viewFund({ ...fund, cityName: null }).headline).toBe("No unusual hot spell coming in Test Town");
});

describe("daysToCompare", () => {
  const compare = (change: Partial<FundReading>) => daysToCompare({ ...fund, ...change }, viewFund({ ...fund, ...change }));

  it("uses the hot days ahead", () => {
    expect(compare({})).toEqual({ firstDay: MON_28_DEC + 2, lastDay: MON_28_DEC + 4, heatExpected: true, limit: 3920 });
  });

  it("leaves out tomorrow, which today's forecast does not cover", () => {
    expect(compare({ soon: { today: null, tomorrow: 4500 } })).toMatchObject({ firstDay: MON_28_DEC + 2 });
  });

  it("uses the whole forecast when no day is hot", () => {
    const forecast = { day: MON_28_DEC, highs: [3000, 3000, 3000, 3000, 3000, 3000] };
    expect(compare({ forecast })).toMatchObject({ firstDay: MON_28_DEC + 2, lastDay: MON_28_DEC + 7, heatExpected: false });
  });

  it("keeps to the paid spell, even once a newer forecast has cooled", () => {
    const forecast = { day: MON_28_DEC, highs: [3000, 3000, 3000, 3000, 3000, 3000] };
    expect(compare({ forecast, payouts: [payout(20, MON_28_DEC + 1)] })).toMatchObject({ firstDay: MON_28_DEC + 1, lastDay: MON_28_DEC + 3, heatExpected: true });
  });

  it("has nothing to compare with an old forecast or none", () => {
    expect(compare({ forecast: null })).toBeNull();
    expect(compare({ forecast: { ...fund.forecast!, day: MON_28_DEC - 1 } })).toBeNull();
  });
});

describe("heightScale", () => {
  it("keeps order and stays inside the chart", () => {
    const height = heightScale(viewFund(fund).days);
    expect(height(4210)).toBe(94);
    expect(height(2810)).toBe(32);
    expect(height(3985)).toBeGreaterThan(height(3920));
  });

  it("copes with every value being the same", () => {
    expect(heightScale([{ day: 1, high: 3000, limit: 3000, hot: false }])(3000)).toBe(32);
  });
});
