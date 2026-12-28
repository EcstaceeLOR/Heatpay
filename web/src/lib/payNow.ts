import type { FundReading } from "./fundView.ts";
import type { HeatPayChain } from "./heatpay.ts";

/** The fee wallet is small, so a bigger fund waits for the morning job. */
export const MOST_WORKERS_NOW = 30;
/** The most gas each step has needed in the contract tests, rounded up. */
const GAS = { trigger: 130_000n, worker: 80_000n };

export type PayResult = "paid" | "nothing" | "big" | "fees";
type Fund = Pick<FundReading, "id" | "status" | "today" | "workers" | "payouts">;
type Chain = Pick<HeatPayChain, "spellToPay" | "trigger" | "payWorkers" | "workersDone" | "fees">;

const HOT_DAYS = 3;
/** Longer than one block, so a payment that someone else has just sent can arrive. */
const ONE_BLOCK = 15_000;

/**
 * Pay a fund whose rule is met, without waiting for the morning job. The contract lets anyone ask and
 * decides by itself, so all this wallet adds is the network's fees. Safe to call again, and safe when
 * two people press at once: each step looks at the contract again before it calls anything a failure.
 */
export async function payNow(read: () => Promise<Fund | null>, chain: Chain, wait = ONE_BLOCK): Promise<PayResult> {
  const first = await read();
  if (first?.status !== "active") return "nothing";
  const { workers } = first;
  const id = BigInt(first.id);
  const isDue = async () => (await chain.spellToPay(id)) !== 0;
  const due = await isDue();
  // Read after the rule: if someone has just unlocked this payment, it is no longer due, but it is here.
  const fund = due ? first : ((await read()) ?? first);
  const unfinished = ({ payouts }: Fund) => payouts.filter((payout) => payout.workersDone < workers).map(({ number }) => number);
  if (!due && unfinished(fund).length === 0) {
    const latest = fund.payouts.at(-1);
    return latest && latest.spellStart + HOT_DAYS > fund.today ? "paid" : "nothing";
  }
  if (workers > MOST_WORKERS_NOW) return "big";
  const { balance, gasPrice } = await chain.fees();
  if (balance < gasPrice * (GAS.trigger + GAS.worker * BigInt(workers) * BigInt(unfinished(fund).length + 1))) return "fees";

  const pause = () => new Promise((done) => setTimeout(done, wait));
  if (due) {
    await chain.trigger(id).catch(async (error: unknown) => {
      await pause();
      if (await isDue()) throw error;
    });
  }
  for (const number of unfinished(due ? ((await read()) ?? first) : fund)) {
    for (let done = await chain.workersDone(id, number); done < workers; ) {
      const problem = await chain.payWorkers(id, number).then(() => null, (error: unknown) => error);
      if (problem) await pause();
      const now = await chain.workersDone(id, number);
      if (now <= done) throw problem ?? new Error("Payments are not moving forward.");
      done = now;
    }
  }
  return "paid";
}
