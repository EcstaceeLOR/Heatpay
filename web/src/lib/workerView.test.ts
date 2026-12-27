import { describe, expect, it, vi } from "vitest";
import type { FundReading } from "./fundView";
import { findWorker, viewWorker } from "./workerView";

const TODAY = 20_815;
const fund: FundReading = {
  id: 2, organisation: "0x000000000000000000000000000000000000a11c", cityId: "beitbridge", cityName: "Beitbridge", today: TODAY, status: "active", startDay: TODAY - 20, endDay: TODAY + 20,
  amountPerWorker: 10n, balance: 0n, workers: 20, limits: [], forecast: null, spellToPay: null, payouts: [],
};
const payout = (workersDone: number, spellStart = TODAY + 2, number = 1) => ({ number, spellStart, workersDone, owed: 200n });

describe("viewWorker", () => {
  it("tells a paid worker which days to stay home", () => {
    expect(viewWorker({ ...fund, payouts: [payout(20)] }, 19, 0n)).toEqual({ state: "paid", payout: 1, days: [TODAY + 2, TODAY + 3, TODAY + 4] });
  });

  it("only says paid to those already reached", () => {
    const paying = { ...fund, payouts: [payout(7)] };
    expect(viewWorker(paying, 6, 0n).state).toBe("paid");
    expect(viewWorker(paying, 7, 0n)).toMatchObject({ state: "onTheWay", days: [TODAY + 2, TODAY + 3, TODAY + 4] });
  });

  it("keeps the advice until the last hot day is over", () => {
    expect(viewWorker({ ...fund, payouts: [payout(20, TODAY - 2)] }, 0, 0n)).toMatchObject({ state: "paid" });
    expect(viewWorker({ ...fund, payouts: [payout(20, TODAY - 3)] }, 0, 0n)).toEqual({ state: "past", payout: 1, days: [] });
  });

  it("does not forget an old payment that never arrived", () => {
    expect(viewWorker({ ...fund, endDay: TODAY - 1, payouts: [payout(7, TODAY - 9)] }, 7, 0n)).toEqual({ state: "onTheWay", payout: 1, days: [] });
  });

  it("says so when the money could not be sent, and still gives the days", () => {
    expect(viewWorker({ ...fund, payouts: [payout(20)] }, 0, 10n)).toMatchObject({ state: "held", days: [TODAY + 2, TODAY + 3, TODAY + 4] });
  });

  it.each<[string, Partial<FundReading>]>([["ready", {}], ["notStarted", { status: "draft" }], ["ended", { endDay: TODAY - 1 }]])("is %s with no payout", (state, change) => {
    expect(viewWorker({ ...fund, ...change }, 0, 0n)).toEqual({ state, payout: null, days: [] });
  });
});

describe("findWorker", () => {
  const list = Array.from({ length: 101 }, (_, i) => `0x${((i + 1) * 3).toString(16).padStart(40, "0")}`);
  const workerAt = vi.fn(async (index: number) => list[index]!);

  it("finds everyone, in few reads and whatever the letter case", async () => {
    for (const [index, worker] of list.entries()) {
      workerAt.mockClear();
      expect(await findWorker(list.length, workerAt, worker.replace("0x", "0X").toUpperCase().replace("0X", "0x"))).toBe(index);
      expect(workerAt.mock.calls.length).toBeLessThanOrEqual(7);
    }
  });

  it("does not find someone who is not on the list", async () => {
    expect(await findWorker(list.length, workerAt, `0x${"4".padStart(40, "0")}`)).toBeNull();
    expect(await findWorker(0, workerAt, list[0]!)).toBeNull();
  });
});
