import { formatEther } from "viem";
import { cityIds, cityKey, type CityId } from "./cities.ts";
import { isoDay } from "./days.ts";
import type { Fund, HeatPayChain } from "./heatpay.ts";
import { MAX_WORKERS } from "./workerList.ts";
import { WrongRun, type Forecast } from "./zeus.ts";

/** Zeus allows 5 requests a minute. */
const PAUSE_BETWEEN_CITIES = 13_000;

/** The most gas each step has needed in the contract tests, rounded up. */
const GAS = { submit: 110_000n, trigger: 130_000n, worker: 80_000n };
/** Payments never use the money for this many days of forecasts. We also warn while there is still enough for one payout for every fund. */
const SPARE_DAYS = 3n;

export type DailyJob = {
  chain: HeatPayChain;
  forecast: (city: CityId) => Promise<Forecast>;
  /** Keep Zeus's exact reply, so the hash on the chain can be checked later. */
  keep: (city: CityId, forecast: Forecast) => Promise<void>;
  log: (line: string) => void;
  sleep: (ms: number) => Promise<void>;
  /** Read and report, but send nothing. */
  dryRun?: boolean;
};

/**
 * Submit today's forecast for every city with an active fund, trigger the funds that meet the
 * rule, and pay their workers. Everything is decided from what is already on the chain, so it is
 * safe to run again after a failure: it carries on without submitting or paying twice.
 *
 * One city or fund failing does not stop the others. Returns what went wrong, empty if nothing did.
 *
 * Anyone can open a fund on the contract, so we do not promise to pay the network fees for all of
 * them. A fund with more workers than our site accepts can still be triggered and paid by anyone.
 */
export async function runDaily({ chain, forecast, keep, log, sleep, dryRun = false }: DailyJob): Promise<string[]> {
  const problems: string[] = [];
  async function attempt(what: string, work: () => Promise<void>) {
    try {
      await work();
    } catch (error) {
      const reason = error instanceof Error ? error.message.split("\n")[0] : String(error);
      problems.push(`${what}: ${reason}`);
      log(`  PROBLEM ${what}: ${reason}`);
    }
  }

  const today = await chain.today();
  log(`${isoDay(today)} (UTC)${dryRun ? ", DRY RUN: nothing will be sent" : ""}`);
  const funds = await chain.funds();
  const open = funds.filter((fund) => fund.active && fund.endDay >= today);
  const running = open.filter(isOurs);
  for (const { id, workers } of open.filter((fund) => !isOurs(fund))) log(`fund ${id}: left to others, because ${workers} workers is more than we pay the fees for`);
  const cities = cityIds.filter((id) => running.some((fund) => fund.city === cityKey(id)));
  if (cities.length === 0) log("No active funds in a known city.");

  const reserve = GAS.submit * SPARE_DAYS * BigInt(cities.length);
  async function checkFees(gas: bigint) {
    const { balance, gasPrice } = await chain.fees();
    if (balance < gasPrice * (gas + reserve)) throw new Error("the forecast wallet has too little for this. Send it some test TAO.");
  }

  let asked = false;
  for (const id of cities) {
    await attempt(id, async () => {
      if ((await chain.latestForecastDay(cityKey(id))) === today) {
        log(`${id}: today's forecast is already submitted`);
        return;
      }
      if (asked) await sleep(PAUSE_BETWEEN_CITIES);
      asked = true;
      const result = await forecast(id);
      log(`${id}: highs from ${isoDay(result.day + 2)}: ${result.highs.map((high) => (high / 100).toFixed(2)).join(", ")}`);
      if (dryRun) return;
      await keep(id, result);
      log(`${id}: submitted ${await chain.submitForecast(cityKey(id), result.day, result.highs, result.fullHash)}`);
    });
  }

  for (const fund of running) {
    await attempt(`fund ${fund.id}`, async () => {
      const spell = await chain.spellToPay(fund.id);
      if (spell === 0) {
        log(`fund ${fund.id}: no payout due`);
        return;
      }
      log(`fund ${fund.id}: HEAT RULE MET, hot spell from ${isoDay(spell)}`);
      if (dryRun) return;
      await checkFees(GAS.trigger);
      log(`fund ${fund.id}: triggered ${await chain.trigger(fund.id)}`);
    });
  }
  await attempt("network fees", async () => {
    const { balance, gasPrice } = await chain.fees();
    const needed = gasPrice * (gasForPayouts(running) + reserve);
    log(`network fees: the forecast wallet has ${formatEther(balance)} test TAO, and should keep at least ${formatEther(needed)}`);
    if (balance < needed) throw new Error("the forecast wallet is running low. Send it some test TAO.");
  });
  if (dryRun) return problems;

  // Every payout ever triggered, so one interrupted on an earlier day is finished too.
  for (const { id, workers, payoutCount } of (await chain.funds()).filter(isOurs)) {
    await attempt(`fund ${id} payments`, async () => {
      for (let n = 1; n <= payoutCount; n++) {
        let done = await chain.workersDone(id, n);
        while (done < workers) {
          await checkFees(GAS.worker * (workers - done));
          const hash = await chain.payWorkers(id, n);
          const now = await chain.workersDone(id, n);
          if (now <= done) throw new Error("Payments are not moving forward.");
          done = now;
          log(`fund ${id}: ${done} of ${workers} workers paid ${hash}`);
        }
      }
    });
  }
  return problems;
}

/**
 * Submit today's forecast for the towns no fund is watching, so that every town's page has its own
 * chart. No payment depends on these. A failure is only written down, and they stop while the wallet
 * still has twice what the funds could need.
 */
export async function forecastOtherTowns({ chain, forecast, keep, log, sleep }: Omit<DailyJob, "dryRun">): Promise<void> {
  const today = await chain.today();
  const watched = (await chain.funds()).filter((fund) => fund.active && fund.endDay >= today && isOurs(fund) && inKnownTown(fund));
  const payouts = gasForPayouts(watched);
  const reserve = GAS.submit * SPARE_DAYS * BigInt(new Set(watched.map(({ city }) => city)).size);
  for (const id of cityIds) {
    try {
      if ((await chain.latestForecastDay(cityKey(id))) === today) continue;
      const { balance, gasPrice } = await chain.fees();
      if (balance < gasPrice * (2n * (payouts + reserve) + GAS.submit)) {
        log("other towns: stopped, to keep the network fees for the funds");
        return;
      }
      await sleep(PAUSE_BETWEEN_CITIES);
      const result = await forecast(id);
      await keep(id, result);
      log(`${id}: submitted for its chart ${await chain.submitForecast(cityKey(id), result.day, result.highs, result.fullHash)}`);
    } catch (error) {
      log(`  ${id}: no chart today. ${error instanceof Error ? error.message.split("\n")[0] : error}`);
      if (error instanceof WrongRun) return; // it would be the same for every town
    }
  }
}

const isOurs = ({ workers }: Fund) => workers <= BigInt(MAX_WORKERS);
const inKnownTown = ({ city }: Fund) => cityIds.some((id) => city === cityKey(id));

/** Enough gas for one payout from every fund that can still make one. An empty fund cannot. */
const gasForPayouts = (funds: Fund[]) =>
  funds
    .filter((fund) => inKnownTown(fund) && fund.balance >= fund.amountPerWorker * fund.workers)
    .reduce((gas, { workers }) => gas + GAS.trigger + GAS.worker * workers, 0n);
