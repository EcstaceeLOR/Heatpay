/**
 * The daily job: read today's 00 UTC forecast, submit it, and pay every fund that meets the rule.
 * Run it once a day between about 01:30 and 07:30 UTC. Safe to run again if it fails.
 *
 *   npm run daily
 *   npm run daily -- --dry-run   look at whatever forecast Zeus has now, and send nothing
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { privateKeyToAccount } from "viem/accounts";
import { forecastOtherTowns, runDaily } from "../src/lib/daily.ts";
import { isoDay } from "../src/lib/days.ts";
import { requireEnv } from "../src/lib/env.ts";
import { connectHeatPay } from "../src/lib/heatpay.ts";
import { fetchForecast } from "../src/lib/zeus.ts";

const dryRun = process.argv.includes("--dry-run");
const { HeatPay } = JSON.parse(await readFile(new URL("../../deployments.json", import.meta.url), "utf8"))["945"];
const account = privateKeyToAccount(/** @type {`0x${string}`} */ (requireEnv("FORECASTER_PRIVATE_KEY")));
const apiKey = requireEnv("ZEUS_API_KEY");
const folder = new URL("../../.local/forecasts/", import.meta.url);

/** @type {import("../src/lib/daily.ts").DailyJob} */
const job = {
  chain: connectHeatPay(HeatPay.address, requireEnv("BITTENSOR_RPC_URL"), account),
  forecast: (city) => fetchForecast(city, { apiKey, anyRun: dryRun }),
  async keep(city, { day, raw }) {
    await mkdir(folder, { recursive: true });
    await writeFile(new URL(`${city}-${isoDay(day)}.json`, folder), raw);
  },
  log: console.log,
  sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
  dryRun,
};
const problems = await runDaily(job);
if (!dryRun && process.env.CRON_SECRET) {
  // By hand, workers' phones are told at once. On other days Vercel's timer does this.
  const alerts = await fetch("https://heatpay-one.vercel.app/api/alerts", { headers: { authorization: `Bearer ${process.env.CRON_SECRET.trim()}` } }).catch(() => null);
  console.log("alerts:", alerts ? `${alerts.status} ${await alerts.text()}` : "the site did not answer");
}
if (!dryRun && problems.length === 0) await forecastOtherTowns(job);
console.log(problems.length ? `\nFINISHED WITH ${problems.length} PROBLEM(S). It is safe to run this again.` : "\nFinished with no problems.");
process.exitCode = problems.length ? 1 : 0;
