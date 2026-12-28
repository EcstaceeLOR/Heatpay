import type { FundReading } from "./fundView.ts";
import type { HeatPayChain } from "./heatpay.ts";

/** The fee wallet is small, so a bigger fund waits for the morning job. */
export const MOST_WORKERS_NOW = 30;
/** The most gas each step has needed in the contract tests, rounded up. */
const GAS = { trigger: 130_000n, worker: 80_000n };

export type PayResult = "paid" | "nothing" | "big" | "fees";
type Chain = Pick<HeatPayChain, "spellToPay" | "trigger" | "payWorkers" | "workersDone" | "fees">;

/**
 * Pay a fund whose rule is met, without waiting for the morning job. The contract lets anyone ask and
 * decides by itself, so all this wallet adds is the network's fees. Safe to call again.
 */
export async function payNow({ id, workers, payouts }: Pick<FundReading, "id" | "workers" | "payouts">, chain: Chain): Promise<PayResult> {
  const fund = BigInt(id);
  const waiting = payouts.filter((payout) => payout.workersDone < workers).map(({ number }) => number);
  const due = (await chain.spellToPay(fund)) !== 0;
  if (!due && waiting.length === 0) return "nothing";
  if (workers > MOST_WORKERS_NOW) return "big";
  const { balance, gasPrice } = await chain.fees();
  if (balance < gasPrice * (GAS.trigger + GAS.worker * BigInt(workers) * BigInt(waiting.length + 1))) return "fees";

  if (due) {
    await chain.trigger(fund);
    waiting.push(payouts.length + 1);
  }
  for (const number of waiting) {
    for (let done = await chain.workersDone(fund, number); done < workers; ) {
      await chain.payWorkers(fund, number);
      const now = await chain.workersDone(fund, number);
      if (now <= done) throw new Error("Payments are not moving forward.");
      done = now;
    }
  }
  return "paid";
}
