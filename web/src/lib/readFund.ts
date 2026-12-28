import { cache } from "react";
import { createPublicClient, http, type Address, type Hex } from "viem";
import { bittensorTestnet, heatPayAddress } from "./chain.ts";
import { cityIds, cityKey, getCity } from "./cities.ts";
import type { FundReading } from "./fundView.ts";
import { heatPayAbi } from "./heatpay.ts";
import { findWorker } from "./workerView.ts";

/** The network refuses to search many more blocks than this at once. */
const BLOCKS_PER_SEARCH = 500n;
const SEARCHES_AT_ONCE = 5;
const SECONDS_PER_BLOCK = 12;
/** Payments normally follow the forecast within hours. Stop looking after two days. */
const SEARCH_SECONDS = 2 * 86_400;

const contract = { address: heatPayAddress as Address, abi: heatPayAbi } as const;

const getReader = cache(() =>
  createPublicClient({
    chain: bittensorTestnet,
    transport: http(process.env.BITTENSOR_RPC_URL?.trim() || undefined, { batch: true, retryCount: 3, retryDelay: 500, timeout: 20_000 }),
  }),
);

/** Read a fund and everything its screen shows. Null if there is no such fund. */
export const readFund = cache(async (id: number): Promise<FundReading | null> => {
  const reader = getReader();
  const args = [BigInt(id)] as const;
  const fund = await reader.readContract({ ...contract, functionName: "getFund", args });
  if (fund.status === 0) return null;

  const [today, workers, limits, forecast, spell, payouts] = await Promise.all([
    reader.readContract({ ...contract, functionName: "today" }),
    reader.readContract({ ...contract, functionName: "workerCount", args }),
    reader.readContract({ ...contract, functionName: "getLimits", args }),
    reader.readContract({ ...contract, functionName: "getLatestForecast", args: [fund.city] }),
    reader.readContract({ ...contract, functionName: "spellToPay", args }),
    Promise.all(
      Array.from({ length: fund.payoutCount }, async (_, i) => {
        const payout = await reader.readContract({ ...contract, functionName: "getPayout", args: [args[0], BigInt(i + 1)] });
        return { ...payout, number: i + 1 };
      }),
    ),
  ]);
  const city = cityIds.find((name) => cityKey(name) === fund.city);
  const [highToday, highTomorrow] = await Promise.all([Number(today), Number(today) + 1].map((day) => forecastHigh(fund.city, day)));
  return {
    id,
    organisation: fund.organisation,
    cityId: city ?? null,
    cityName: city ? getCity(city).name : null,
    today: Number(today),
    status: fund.status === 2 ? "active" : "draft",
    startDay: fund.startDay,
    endDay: fund.endDay,
    amountPerWorker: fund.amountPerWorker,
    balance: fund.balance,
    workers: Number(workers),
    limits,
    forecast: forecast.day === 0 ? null : forecast,
    soon: { today: highToday!, tomorrow: highTomorrow! },
    spellToPay: spell === 0n ? null : Number(spell),
    payouts,
  };
});

/** Past forecasts never change, so each is only looked up once. */
const pastHighs = new Map<string, number | null>();

/**
 * What the last forecast made at least two days before a day said its high would be. The contract
 * only keeps the newest forecast, so this asks the network what it held back then. Only for showing:
 * no payment depends on it. Null if there was no forecast, or the network could not say.
 */
async function forecastHigh(city: Hex, day: number): Promise<number | null> {
  const key = `${city}/${day}`;
  const known = pastHighs.get(key);
  if (known !== undefined) return known;
  try {
    const latest = await latestBlock();
    const lastMoment = (day - 1) * 86_400 - 1;
    const blockNumber = latest.number - BigInt(Math.ceil((Number(latest.timestamp) - lastMoment) / SECONDS_PER_BLOCK));
    const { day: madeOn, highs } = await getReader().readContract({ ...contract, functionName: "getLatestForecast", args: [city], blockNumber });
    const high = highs[day - madeOn - 2] ?? null;
    pastHighs.set(key, high);
    return high;
  } catch {
    return null;
  }
}

const latestBlock = cache(() => getReader().getBlock());

/** A worker's place in a fund's list, and any money that could not be sent to them. Null if not in the list. */
export async function readWorker(fund: FundReading, worker: Address): Promise<{ index: number; held: bigint } | null> {
  const reader = getReader();
  const workerAt = (index: number) => reader.readContract({ ...contract, functionName: "workerAt", args: [BigInt(fund.id), BigInt(index)] });
  const [index, held] = await Promise.all([
    findWorker(fund.workers, workerAt, worker),
    reader.readContract({ ...contract, functionName: "unclaimed", args: [worker] }),
  ]);
  return index === null ? null : { index, held };
}

export type Proof = {
  /** `paidTo` is for finding one worker's payment. Do not show the others to them. */
  transactions: { hash: Hex; unlocked: boolean; paidTo: Address[]; failed: number; time: Date }[];
  /** True once the unlocking and every worker's payment have been found. */
  complete: boolean;
};

/** A finished payout never changes, so its proof is only looked up once. */
const finished = new Map<string, Proof>();

/** Find the transactions behind a payout by searching the chain from the day of its forecast. */
export async function readProof(fundId: number, payout: number, workers: number): Promise<Proof> {
  const key = `${fundId}/${payout}`;
  const known = finished.get(key);
  if (known) return known;

  const reader = getReader();
  const args = { fundId: BigInt(fundId), number: BigInt(payout) };
  const [latest, { forecastDay }] = await Promise.all([
    reader.getBlock(),
    reader.readContract({ ...contract, functionName: "getPayout", args: [args.fundId, args.number] }),
  ]);
  const age = Number(latest.timestamp) - forecastDay * 86_400;
  const back = BigInt(Math.max(0, Math.ceil(age / SECONDS_PER_BLOCK)));
  const start = latest.number > back ? latest.number - back : 0n;
  const end = [latest.number, start + BigInt(SEARCH_SECONDS / SECONDS_PER_BLOCK)].reduce((a, b) => (a < b ? a : b));

  const found = new Map<Hex, { hash: Hex; block: bigint; unlocked: boolean; paidTo: Address[]; failed: number }>();
  let handled = 0;
  let unlocked = false;
  const search = async (fromBlock: bigint) => {
    const toBlock = fromBlock + BLOCKS_PER_SEARCH - 1n < end ? fromBlock + BLOCKS_PER_SEARCH - 1n : end;
    const [triggered, paid, failed] = await Promise.all(
      (["PayoutTriggered", "WorkerPaid", "PaymentFailed"] as const).map((eventName) =>
        reader.getContractEvents({ ...contract, eventName, args, fromBlock, toBlock }),
      ),
    );
    return [...triggered!, ...paid!, ...failed!];
  };

  for (let from = start; from <= end && !(unlocked && handled >= workers); from += BLOCKS_PER_SEARCH * BigInt(SEARCHES_AT_ONCE)) {
    const starts = Array.from({ length: SEARCHES_AT_ONCE }, (_, i) => from + BLOCKS_PER_SEARCH * BigInt(i)).filter((block) => block <= end);
    for (const log of (await Promise.all(starts.map(search))).flat()) {
      const entry = found.get(log.transactionHash) ?? { hash: log.transactionHash, block: log.blockNumber, unlocked: false, paidTo: [], failed: 0 };
      if (log.eventName === "PayoutTriggered") entry.unlocked = unlocked = true;
      else {
        handled++;
        if (log.eventName === "WorkerPaid") entry.paidTo.push(log.args.worker!);
        else entry.failed++;
      }
      found.set(log.transactionHash, entry);
    }
  }

  const transactions = await Promise.all(
    [...found.values()]
      .sort((a, b) => Number(a.block - b.block))
      .map(async ({ block, ...entry }) => ({ ...entry, time: new Date(Number((await reader.getBlock({ blockNumber: block })).timestamp) * 1000) })),
  );
  const proof = { transactions, complete: unlocked && handled >= workers };
  if (proof.complete) finished.set(key, proof);
  return proof;
}
