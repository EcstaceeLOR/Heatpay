import { unstable_cache } from "next/cache";
import { requireEnv } from "./env.ts";
import { shareWork } from "./shareWork.ts";
import { findWarnings, type WarningSearch } from "./warnings.ts";

const SIX_HOURS = 6 * 3_600;
const PAUSE_AFTER_FAILURE = 10 * 60_000;

/** Every search costs money, so all visitors share one result. Null when the search failed. */
export const cachedWarnings = shareWork("Warning search", PAUSE_AFTER_FAILURE, unstable_cache(
  (query: WarningSearch) => findWarnings(query, { desearchKey: requireEnv("DESEARCH_API_KEY"), chutesKey: requireEnv("CHUTES_API_KEY") }),
  ["warnings-1"],
  { revalidate: SIX_HOURS },
));
