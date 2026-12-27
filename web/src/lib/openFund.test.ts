import type { Address } from "viem";
import { describe, expect, it, vi } from "vitest";
import { cityKey } from "./cities";
import { openFund, openSteps, takeBack, withTimeLimit, type FundChain, type FundPlan } from "./openFund";

const TODAY = 20_815;
const wallet = (n: number) => `0x${n.toString(16).padStart(40, "0")}` as Address;
const plan: FundPlan = { city: "beitbridge", days: 60, amount: 100_000_000n, times: 3, workers: [wallet(0xb0), wallet(3), wallet(0x20)] };
const DEPOSIT = 900_000_000n;

/** A pretend network that can lose the connection just before or just after a chosen call. */
function setup(fail?: { at: keyof FundChain; after: boolean }) {
  const state = { dollars: 0n, allowance: 0n, funds: [] as { workers: Address[]; locked: bigint }[] };
  let broken = fail;
  const chain = Object.fromEntries(Object.entries({
    today: async () => TODAY,
    ensureGas: async () => {},
    testDollars: async () => state.dollars,
    allowance: async () => state.allowance,
    mint: async (amount) => void (state.dollars += amount),
    approve: async (amount) => void (state.allowance = amount),
    isLocked: async (id) => state.funds[id - 1]!.locked > 0n,
    workerCount: async (id) => state.funds[id - 1]!.workers.length,
    createFund: async () => state.funds.push({ workers: [], locked: 0n }),
    addWorkers: async (id, workers) => void state.funds[id - 1]!.workers.push(...workers),
    activate: async (id, deposit) => {
      if (state.dollars < deposit || state.allowance < deposit || state.funds[id - 1]!.locked) throw new Error("refused");
      state.dollars -= deposit;
      state.allowance -= deposit;
      state.funds[id - 1]!.locked = deposit;
    },
    unusedMoney: async (id) => state.funds[id - 1]!.locked,
    ensureRefundGas: async () => {},
    refund: async (id) => {
      if (!state.funds[id - 1]!.locked) throw new Error("refused");
      state.dollars += state.funds[id - 1]!.locked;
      state.funds[id - 1]!.locked = 0n;
    },
  } satisfies FundChain).map(([name, call]) => [name, vi.fn(async (...args: never[]) => {
    const breaks = broken?.at === name ? broken : undefined;
    if (breaks) broken = undefined;
    if (breaks && !breaks.after) throw new Error("connection lost");
    const result = await (call as (...args: never[]) => Promise<unknown>)(...args);
    if (breaks) throw new Error("connection lost");
    return result;
  })])) as unknown as FundChain;
  const saved = { id: null as number | null };
  const open = (steps: string[] = []) => openFund(plan, saved.id, chain, { onStep: (step) => steps.push(step), onCreated: (id) => (saved.id = id) });
  return { state, chain, open };
}

it("gives up on a call that never answers, then carries on", async () => {
  vi.useFakeTimers();
  const { state, chain } = setup();
  vi.mocked(chain.addWorkers).mockImplementationOnce(() => new Promise(() => {}));
  const limited = withTimeLimit(chain, 90_000);
  const onCreated = vi.fn();
  const stuck = expect(openFund(plan, null, limited, { onStep: () => {}, onCreated })).rejects.toThrow("addWorkers took too long");
  await vi.advanceTimersByTimeAsync(90_000);
  await stuck;
  expect(await openFund(plan, onCreated.mock.calls[0]![0], limited, { onStep: () => {}, onCreated })).toBe(1);
  expect(state.funds).toMatchObject([{ locked: DEPOSIT }]);
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
});

describe("openFund", () => {
  it("opens and locks a fund with the right rule, workers and money", async () => {
    const { state, chain, open } = setup();
    const steps: string[] = [];
    expect(await open(steps)).toBe(1);
    expect(steps).toEqual(openSteps.map(({ id }) => id));
    expect(state).toMatchObject({ dollars: 0n, funds: [{ workers: [wallet(3), wallet(0x20), wallet(0xb0)], locked: DEPOSIT }] });
    const [city, start, end, amount, limits] = vi.mocked(chain.createFund).mock.calls[0]!;
    expect([city, start, end, amount, limits.length]).toEqual([cityKey("beitbridge"), TODAY, TODAY + 59, 100_000_000n, 60]);
  });

  it("asks for large amounts in parts the test token allows", async () => {
    const { chain } = setup();
    await openFund({ ...plan, amount: 2_500_000_000n }, null, chain, { onStep: () => {}, onCreated: () => {} });
    expect(vi.mocked(chain.mint).mock.calls).toEqual([[10_000_000_000n], [10_000_000_000n], [2_500_000_000n]]);
  });

  const calls = ["ensureGas", "mint", "approve", "addWorkers", "activate"] as const;
  it.each(calls.flatMap((at) => [{ at, after: false }, { at, after: true }]))("carries on after a lost connection at $at (after: $after)", async (fail) => {
    const { state, open } = setup(fail);
    await expect(open()).rejects.toThrow("connection lost");
    expect(await open()).toBe(1);
    expect(state.funds).toEqual([{ workers: [wallet(3), wallet(0x20), wallet(0xb0)], locked: DEPOSIT }]);
    expect(state.dollars).toBe(0n);
  });

  it("only asks for the fees still to come", async () => {
    const { chain, open } = setup({ at: "activate", after: false });
    await expect(open()).rejects.toThrow("connection lost");
    await open();
    expect(vi.mocked(chain.ensureGas).mock.calls).toEqual([[3, 60], [0, 0]]);
  });

  it("locks only one fund if the answer to the rule step is lost", async () => {
    const { state, open } = setup({ at: "createFund", after: true });
    await expect(open()).rejects.toThrow("connection lost");
    expect(await open()).toBe(2);
    expect(state.funds.map(({ locked }) => locked)).toEqual([0n, DEPOSIT]);
  });
});

describe("takeBack", () => {
  it("returns what is left to the organisation", async () => {
    const { state, chain, open } = setup();
    await takeBack(await open(), chain);
    expect(state).toMatchObject({ dollars: DEPOSIT, funds: [{ locked: 0n }] });
  });

  it.each([true, false])("can be pressed again after a lost connection (money already sent: %s)", async (after) => {
    const { state, chain, open } = setup({ at: "refund", after });
    const id = await open();
    await expect(takeBack(id, chain)).rejects.toThrow("connection lost");
    await takeBack(id, chain);
    expect(state.dollars).toBe(DEPOSIT);
  });
});
