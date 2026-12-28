import { unstable_cache } from "next/cache";
import { dayNumber, isoDay } from "./days.ts";
import type { FundReading } from "./fundView.ts";
import { readFund } from "./readFund.ts";

/** Our own running funds, for the front page. */
const SHOWN = [2, 3];

export type LiveFunds = { readAt: number; funds: FundReading[] };

/**
 * The last reading is kept, so visitors do not wait for the network. One older than a minute is still
 * shown, while a new one is made for the next look. The day is part of the key, so "today" is never
 * yesterday.
 */
const reading = unstable_cache(
  async (_day: string) => {
    const results = await Promise.allSettled(SHOWN.map(readFund));
    const funds = results.flatMap((result) => (result.status === "fulfilled" && result.value ? [result.value] : []));
    if (funds.length === 0) throw new Error("The network did not answer.");
    return pack({ readAt: Date.now(), funds });
  },
  ["live-funds-1"],
  { revalidate: 60 },
);

/** Null when the network does not answer and there is no reading from today. */
export async function readLiveFunds(): Promise<LiveFunds | null> {
  return reading(isoDay(dayNumber(new Date()))).then(unpack, () => null);
}

/** The store only holds text, which has no way to write the contract's large whole numbers. */
export const pack = (live: LiveFunds): string => JSON.stringify(live, (_, value: unknown) => (typeof value === "bigint" ? { bigint: String(value) } : value));
export const unpack = (text: string): LiveFunds =>
  JSON.parse(text, (_, value: { bigint?: string } | null) => (typeof value?.bigint === "string" ? BigInt(value.bigint) : value)) as LiveFunds;
