/**
 * Show a city's forecast highs next to its heat limits. Looks only: it submits nothing.
 *
 *   npm run forecast -- tunis            today's 00 UTC forecast, the one the rule uses
 *   npm run forecast -- tunis --any-run  whatever Zeus has now
 */
import { cityIds, heatLimits, isCityId } from "../src/lib/cities.ts";
import { isoDay } from "../src/lib/days.ts";
import { requireEnv } from "../src/lib/env.ts";
import { fetchForecast } from "../src/lib/zeus.ts";

const [id = "", flag] = process.argv.slice(2);
if (!isCityId(id)) throw new Error(`Choose a city: ${cityIds.join(", ")}`);

const { day, highs, fullHash, provenance } = await fetchForecast(id, { apiKey: requireEnv("ZEUS_API_KEY"), anyRun: flag === "--any-run" });
const limits = heatLimits(id, day + 2, day + 7);
/** @param {number | undefined} value */
const degrees = (value) => `${((value ?? 0) / 100).toFixed(2)}C`;
console.log(`${id}, forecast of ${isoDay(day)}`);
highs.forEach((high, i) => console.log(`  ${isoDay(day + 2 + i)}  high ${degrees(high)}  limit ${degrees(limits[i])}  ${high > (limits[i] ?? 0) ? "HOT" : "-"}`));
console.log("from", provenance ?? "unknown miner");
console.log("hash", fullHash);
