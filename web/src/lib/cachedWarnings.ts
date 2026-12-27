import { unstable_cache } from "next/cache";
import { requireEnv } from "./env.ts";
import { findWarnings, type Warning, type WarningSearch } from "./warnings.ts";

const SIX_HOURS = 6 * 3_600;
const PAUSE_AFTER_FAILURE = 10 * 60_000;

/** Every search costs money, so all visitors share one result. */
const search = unstable_cache(
  (query: WarningSearch) => findWarnings(query, { desearchKey: requireEnv("DESEARCH_API_KEY"), chutesKey: requireEnv("CHUTES_API_KEY") }),
  ["warnings-1"],
  { revalidate: SIX_HOURS },
);

const running = new Map<string, Promise<Warning[] | null>>();
const failedAt = new Map<string, number>();

/** Null when the search failed. It is then left alone for a while, so a fault cannot spend the credit. */
export async function cachedWarnings(query: WarningSearch): Promise<Warning[] | null> {
  const key = JSON.stringify(query);
  if (Date.now() - (failedAt.get(key) ?? 0) < PAUSE_AFTER_FAILURE) return null;
  const known = running.get(key);
  if (known) return known;
  const attempt = search(query)
    .catch((error: unknown) => {
      failedAt.set(key, Date.now());
      console.error("Warning search failed:", error instanceof Error ? error.message : error);
      return null;
    })
    .finally(() => running.delete(key));
  running.set(key, attempt);
  return attempt;
}
