import { expect, it, vi } from "vitest";
import { MOST_WORKERS_NOW, payNow } from "./payNow";

const SPELL = 20_817;

function setup({ due = true, done = [] as number[], balance = 10n ** 18n, workers = 7, today = SPELL - 2 } = {}) {
  const paid = [...done];
  const state = { due };
  const unlock = () => { paid.push(0); state.due = false; };
  const payFive = (number: number) => { paid[number - 1] = Math.min(workers, paid[number - 1]! + 5); };
  const chain = {
    spellToPay: vi.fn(async () => (state.due ? SPELL : 0)),
    trigger: vi.fn(async () => (unlock(), "0x1" as const)),
    payWorkers: vi.fn(async (_: bigint, number: number) => (payFive(number), "0x2" as const)),
    workersDone: vi.fn(async (_: bigint, number: number) => BigInt(paid[number - 1]!)),
    fees: vi.fn(async () => ({ balance, gasPrice: 10n ** 10n })),
  };
  const read = vi.fn(async () => ({
    id: 6, status: "active" as const, today, workers, payouts: paid.map((workersDone, i) => ({ number: i + 1, spellStart: SPELL, workersDone, owed: 0n })),
  }));
  return { chain, read, paid, unlock, payFive, pay: () => payNow(read, chain, 0) };
}

it("unlocks the money and pays every worker", async () => {
  const { chain, paid, pay } = setup();
  expect(await pay()).toBe("paid");
  expect(paid).toEqual([7]);
  expect(chain.trigger).toHaveBeenCalledTimes(1);
});

it("finishes a payout that was interrupted, without unlocking more", async () => {
  const { chain, paid, pay } = setup({ due: false, done: [7, 5] });
  expect(await pay()).toBe("paid");
  expect(paid).toEqual([7, 7]);
  expect(chain.trigger).not.toHaveBeenCalled();
  expect(chain.payWorkers).toHaveBeenCalledExactlyOnceWith(6n, 2);
});

it("carries on when someone else unlocks the money between our two looks", async () => {
  const { chain, paid, unlock, pay } = setup();
  chain.spellToPay.mockImplementationOnce(async () => (unlock(), 0));
  expect(await pay()).toBe("paid");
  expect(paid).toEqual([7]);
  expect(chain.trigger).not.toHaveBeenCalled();
});

it("carries on when someone else is faster with either step", async () => {
  const { chain, paid, unlock, payFive, pay } = setup();
  chain.trigger.mockImplementationOnce(async () => { unlock(); throw new Error("Nothing to pay."); });
  chain.payWorkers.mockImplementationOnce(async (_, number) => { payFive(number); throw new Error("Already sent."); });
  expect(await pay()).toBe("paid");
  expect(paid).toEqual([7]);
});

it("says everyone was paid when someone else has just finished", async () => {
  const { chain, pay } = setup({ due: false, done: [7] });
  expect(await pay()).toBe("paid");
  expect(chain.payWorkers).not.toHaveBeenCalled();
});

it("reports a step that really failed", async () => {
  const locked = setup();
  locked.chain.trigger.mockRejectedValue(new Error("The network is down."));
  await expect(locked.pay()).rejects.toThrow("The network is down.");
  const stuck = setup({ due: false, done: [2] });
  stuck.chain.payWorkers.mockRejectedValue(new Error("The network is down."));
  await expect(stuck.pay()).rejects.toThrow("The network is down.");
  expect(stuck.paid).toEqual([2]);
});

it("sends nothing when the rule is not met, the fund is big, or the fees are short", async () => {
  const calm = setup({ due: false, done: [7], today: SPELL + 3 });
  expect(await calm.pay()).toBe("nothing");
  const big = setup({ workers: MOST_WORKERS_NOW + 1 });
  expect(await big.pay()).toBe("big");
  const poor = setup({ balance: (130_000n + 7n * 80_000n) * 10n ** 10n - 1n });
  expect(await poor.pay()).toBe("fees");
  for (const { chain } of [calm, big, poor]) for (const send of [chain.trigger, chain.payWorkers]) expect(send).not.toHaveBeenCalled();
});
