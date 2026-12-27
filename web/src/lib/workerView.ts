import type { FundReading } from "./fundView.ts";

const HOT_DAYS = 3;

export type WorkerState = "paid" | "held" | "onTheWay" | "past" | "ready" | "notStarted" | "ended";

export type WorkerView = {
  state: WorkerState;
  /** The payout this is about, if any. */
  payout: number | null;
  /** The days to stay home, unless they are over. */
  days: number[];
};

/**
 * What one worker needs to know. Workers are paid in list order, so the first `workersDone` of them
 * have been dealt with. `held` is money that could not be sent to this worker's wallet.
 */
export function viewWorker(fund: FundReading, index: number, held: bigint): WorkerView {
  const { payouts, today } = fund;
  const waiting = payouts.find(({ workersDone }) => workersDone <= index);
  const latest = payouts.at(-1);
  const payout = waiting ?? latest ?? null;
  const over = payout !== null && payout.spellStart + HOT_DAYS <= today;
  const days = payout && !over ? Array.from({ length: HOT_DAYS }, (_, i) => payout.spellStart + i) : [];

  const state: WorkerState =
    held > 0n ? "held"
    : waiting ? "onTheWay"
    : payout && !over ? "paid"
    : fund.status === "draft" ? "notStarted"
    : today > fund.endDay ? "ended"
    : payout ? "past"
    : "ready";
  return { state, payout: payout?.number ?? null, days };
}

/** Find a worker's place in the fund's list, which the contract keeps in address order. Null if not in it. */
export async function findWorker(count: number, workerAt: (index: number) => Promise<string>, worker: string): Promise<number | null> {
  const target = BigInt(worker);
  let low = 0;
  let high = count - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const found = BigInt(await workerAt(middle));
    if (found === target) return middle;
    if (found < target) low = middle + 1;
    else high = middle - 1;
  }
  return null;
}
