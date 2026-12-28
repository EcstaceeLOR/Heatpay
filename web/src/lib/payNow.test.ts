import { expect, it, vi } from "vitest";
import { MOST_WORKERS_NOW, payNow } from "./payNow";

function setup({ due = true, done = [] as number[], balance = 10n ** 18n } = {}) {
  const paid = [...done];
  const chain = {
    spellToPay: vi.fn(async () => (due ? 20_817 : 0)),
    trigger: vi.fn(async () => (paid.push(0), "0x1" as const)),
    payWorkers: vi.fn(async (_: bigint, number: number) => ((paid[number - 1] = Math.min(7, paid[number - 1]! + 5)), "0x2" as const)),
    workersDone: vi.fn(async (_: bigint, number: number) => BigInt(paid[number - 1]!)),
    fees: vi.fn(async () => ({ balance, gasPrice: 10n ** 10n })),
  };
  const fund = { id: 6, workers: 7, payouts: done.map((workersDone, i) => ({ number: i + 1, spellStart: 20_817, workersDone, owed: 0n })) };
  return { chain, fund, paid };
}

it("unlocks the money and pays every worker", async () => {
  const { chain, fund, paid } = setup();
  expect(await payNow(fund, chain)).toBe("paid");
  expect(paid).toEqual([7]);
  expect(chain.trigger).toHaveBeenCalledTimes(1);
});

it("finishes a payout that was interrupted, without unlocking more", async () => {
  const { chain, fund, paid } = setup({ due: false, done: [7, 5] });
  expect(await payNow(fund, chain)).toBe("paid");
  expect(paid).toEqual([7, 7]);
  expect(chain.trigger).not.toHaveBeenCalled();
  expect(chain.payWorkers).toHaveBeenCalledExactlyOnceWith(6n, 2);
});

it("sends nothing when the rule is not met, the fund is big, or the fees are short", async () => {
  const calm = setup({ due: false, done: [7] });
  expect(await payNow(calm.fund, calm.chain)).toBe("nothing");
  const big = setup();
  expect(await payNow({ ...big.fund, workers: MOST_WORKERS_NOW + 1 }, big.chain)).toBe("big");
  const poor = setup({ balance: (130_000n + 7n * 80_000n) * 10n ** 10n - 1n });
  expect(await payNow(poor.fund, poor.chain)).toBe("fees");
  for (const { chain } of [calm, big, poor]) for (const send of [chain.trigger, chain.payWorkers]) expect(send).not.toHaveBeenCalled();
});
