import { unstable_cache } from "next/cache";
import { createPublicClient, http } from "viem";
import { bittensorTestnet, heatPayAddress } from "./chain.ts";
import { cityIds, cityKey, type CityId } from "./cities.ts";
import { dayNumber } from "./days.ts";
import { heatPayAbi } from "./heatpay.ts";
import type { Towns } from "./towns.ts";

const contract = { address: heatPayAddress, abi: heatPayAbi } as const;
/** Enough for this test version. Older funds drop off the lists, but still work and still pay. */
const MOST_FUNDS = 60;

/**
 * Visitors do not wait for the network: they get the last reading, and one older than two minutes is
 * replaced for the next look. The day is part of the key, so "today" is never yesterday.
 */
const reading = unstable_cache(async (today: number): Promise<Towns> => {
  const reader = createPublicClient({
    chain: bittensorTestnet,
    transport: http(process.env.BITTENSOR_RPC_URL?.trim() || undefined, { batch: true, retryCount: 2, timeout: 20_000 }),
  });
  const [count, latest] = await Promise.all([
    reader.readContract({ ...contract, functionName: "fundCount" }),
    Promise.all(cityIds.map((id) => reader.readContract({ ...contract, functionName: "getLatestForecast", args: [cityKey(id)] }))),
  ]);
  const forecasts: Towns["forecasts"] = {};
  cityIds.forEach((id, i) => {
    const { day, highs } = latest[i]!;
    if (day > 0) forecasts[id] = { day, highs: [...highs] };
  });

  const ids = Array.from({ length: Math.min(Number(count), MOST_FUNDS) }, (_, i) => count - BigInt(i));
  const funds = await Promise.all(ids.map(async (id) => {
    const fund = await reader.readContract({ ...contract, functionName: "getFund", args: [id] });
    const city = cityIds.find((name) => cityKey(name) === fund.city);
    if (!city || fund.status !== 2) return null;
    const [workers, ...payouts] = await Promise.all([
      reader.readContract({ ...contract, functionName: "workerCount", args: [id] }),
      ...Array.from({ length: fund.payoutCount }, (_, i) => reader.readContract({ ...contract, functionName: "getPayout", args: [id, BigInt(i + 1)] })),
    ]);
    const payments = payouts.reduce((sum, { workersDone }) => sum + workersDone, 0);
    return { id: Number(id), city: city as CityId, workers: Number(workers), endDay: fund.endDay, payments, dollars: payments * Number(fund.amountPerWorker / 10_000n) / 100 };
  }));
  const real = funds.filter((fund) => fund !== null);
  return {
    today, forecasts,
    funds: real.filter(({ endDay }) => endDay >= today).map(({ id, city, workers, endDay }) => ({ id, city, workers, endDay })),
    paid: { payments: real.reduce((sum, { payments }) => sum + payments, 0), dollars: real.reduce((sum, { dollars }) => sum + dollars, 0) },
  };
}, ["towns-1"], { revalidate: 120 });

/** Null when the network does not answer and there is no reading from today. */
export const readTowns = (): Promise<Towns | null> => reading(dayNumber(new Date())).catch(() => null);
