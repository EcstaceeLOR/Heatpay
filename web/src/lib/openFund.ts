import type { Address, Hex } from "viem";
import { cityKey, heatLimits, type CityId } from "./cities.ts";

export type FundPlan = {
  city: CityId;
  days: number;
  /** For each worker in each heatwave, in the token's smallest unit. */
  amount: bigint;
  /** How many heatwaves the money should cover. */
  times: number;
  workers: Address[];
};

/** What opening a fund and taking back unused money need from the network, sent by the organisation's own wallet. */
export type FundChain = {
  today(): Promise<number>;
  /** Make sure the wallet can pay the network's fees for the workers and days still to send. */
  ensureGas(workers: number, days: number): Promise<void>;
  testDollars(): Promise<bigint>;
  allowance(): Promise<bigint>;
  mint(amount: bigint): Promise<void>;
  approve(amount: bigint): Promise<void>;
  isLocked(fundId: number): Promise<boolean>;
  workerCount(fundId: number): Promise<number>;
  createFund(city: Hex, startDay: number, endDay: number, amount: bigint, limits: number[]): Promise<number>;
  addWorkers(fundId: number, workers: Address[]): Promise<void>;
  activate(fundId: number, deposit: bigint): Promise<void>;
  unusedMoney(fundId: number): Promise<bigint>;
  ensureRefundGas(): Promise<void>;
  refund(fundId: number): Promise<void>;
};

export const openSteps = [
  { id: "wallet", label: "Prepare your organisation's wallet" },
  { id: "dollars", label: "Get the test dollars" },
  { id: "rule", label: "Write the heat rule" },
  { id: "workers", label: "Add the workers" },
  { id: "lock", label: "Lock the money" },
] as const;
export type StepId = (typeof openSteps)[number]["id"];

/** The same steps when the organisation confirms each one in its own wallet. */
export const ownWalletSteps: { id: StepId; label: string }[] = [
  { id: "wallet", label: "Check your wallet can pay the fees" },
  { id: "dollars", label: "Allow HeatPay to take the money" },
  { id: "rule", label: "Write the heat rule" },
  { id: "workers", label: "Add the workers" },
  { id: "lock", label: "Send the money and lock it" },
];

/**
 * Give up on any call that takes too long, so a lost connection can never leave the page stuck.
 * One call that was given up on may still go through. openFund looks for that when it runs again.
 */
export function withTimeLimit(chain: FundChain, limit: number): FundChain {
  const limited = Object.entries(chain).map(([name, call]) => [name, async (...args: unknown[]) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tooLong = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${name} took too long.`)), limit);
    });
    try {
      return await Promise.race([(call as (...args: unknown[]) => Promise<unknown>)(...args), tooLong]);
    } finally {
      clearTimeout(timer);
    }
  }]);
  return Object.fromEntries(limited) as FundChain;
}

/** The most the test token gives out at once. */
const MAX_MINT = 10_000_000_000n;

export const depositFor = ({ amount, times, workers }: Pick<FundPlan, "amount" | "times" | "workers">) => amount * BigInt(times) * BigInt(workers.length);

/**
 * Open and lock a fund. Each step first looks at what the network already has, so after a lost
 * connection or a closed page it can be called again, with the fund's number if `onCreated` gave one.
 */
export async function openFund(plan: FundPlan, known: number | null, chain: FundChain, { onStep, onCreated }: { onStep: (step: StepId) => void; onCreated: (fundId: number) => void }): Promise<number> {
  const deposit = depositFor(plan);
  if (known !== null && (await chain.isLocked(known))) return known;

  onStep("wallet");
  const added = known !== null && (await chain.workerCount(known)) > 0;
  await chain.ensureGas(added ? 0 : plan.workers.length, known === null ? plan.days : 0);

  onStep("dollars");
  await getDollars(deposit, chain);
  if ((await chain.allowance()) < deposit) await chain.approve(deposit);

  onStep("rule");
  let fundId = known;
  if (fundId === null) {
    const start = await chain.today();
    const end = start + plan.days - 1;
    fundId = await chain.createFund(cityKey(plan.city), start, end, plan.amount, heatLimits(plan.city, start, end));
    onCreated(fundId);
  }

  onStep("workers");
  if (!added) {
    await chain.addWorkers(fundId, plan.workers.toSorted((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1)));
  }

  onStep("lock");
  await chain.activate(fundId, deposit);
  return fundId;
}

/** Top the wallet up with test dollars. Real money would have to be there already. */
export async function getDollars(needed: bigint, chain: Pick<FundChain, "testDollars" | "mint">): Promise<void> {
  for (let have = await chain.testDollars(); have < needed; ) {
    const more = needed - have < MAX_MINT ? needed - have : MAX_MINT;
    await chain.mint(more);
    have += more;
  }
}

/** Take back what is left in a fund that has ended. Safe to call again after a lost connection. */
export async function takeBack(fundId: number, chain: FundChain): Promise<void> {
  if ((await chain.unusedMoney(fundId)) === 0n) return;
  await chain.ensureRefundGas();
  await chain.refund(fundId);
}
