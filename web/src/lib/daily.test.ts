import type { Hex } from "viem";
import { describe, expect, it, vi } from "vitest";
import { cityIds, cityKey, type CityId } from "./cities";
import { forecastOtherTowns, runDaily } from "./daily";
import type { Fund, HeatPayChain } from "./heatpay";
import { WrongRun, type Forecast } from "./zeus";

const TODAY = 20_815;
const HASH = "0xabc" as Hex;

/** A pretend contract with the same bookkeeping as the real one. */
function setup(cities: (CityId | "unknown")[], hot: CityId[] = [], workers = 90n) {
  const funds: Fund[] = cities.map((city, i) => ({
    id: BigInt(i + 1), active: true, endDay: TODAY + 10, amountPerWorker: 10n, balance: 9_999n, payoutCount: 0, workers,
    city: city === "unknown" ? "0x1234" : cityKey(city),
  }));
  const submitted = new Map<Hex, number>();
  const done = new Map<string, bigint>();
  const chain = {
    today: vi.fn(async () => TODAY),
    funds: vi.fn(async () => funds.map((f) => ({ ...f }))),
    latestForecastDay: vi.fn(async (city: Hex) => submitted.get(city) ?? 0),
    spellToPay: vi.fn(async (id: bigint) => {
      const fund = funds[Number(id) - 1]!;
      const isHot = hot.some((c) => cityKey(c) === fund.city) && submitted.get(fund.city) === TODAY;
      return isHot && fund.payoutCount === 0 ? TODAY + 2 : 0;
    }),
    workersDone: vi.fn(async (id: bigint, n: number) => done.get(`${id}/${n}`) ?? 0n),
    submitForecast: vi.fn(async (city: Hex, day: number) => (submitted.set(city, day), HASH)),
    trigger: vi.fn(async (id: bigint) => (funds[Number(id) - 1]!.payoutCount++, HASH)),
    payWorkers: vi.fn(async (id: bigint, n: number) => {
      const key = `${id}/${n}`;
      const next = (done.get(key) ?? 0n) + 50n;
      done.set(key, next > workers ? workers : next);
      return HASH;
    }),
    fees: vi.fn(async () => ({ balance: 10n ** 18n, gasPrice: 10n ** 10n })),
  } satisfies HeatPayChain;
  const job = {
    chain,
    forecast: vi.fn(async (): Promise<Forecast> => ({ day: TODAY, highs: [4000, 4000, 4000, 3000, 3000, 3000], fullHash: HASH, raw: "{}", provenance: null })),
    keep: vi.fn(async () => {}),
    log: vi.fn(),
    sleep: vi.fn(async () => {}),
  };
  return { chain, job, funds, done };
}

describe("runDaily", () => {
  it("submits, triggers and pays everyone in batches", async () => {
    const { chain, job, done } = setup(["beitbridge"], ["beitbridge"]);
    expect(await runDaily(job)).toEqual([]);
    expect(chain.submitForecast).toHaveBeenCalledExactlyOnceWith(cityKey("beitbridge"), TODAY, [4000, 4000, 4000, 3000, 3000, 3000], HASH);
    expect(chain.trigger).toHaveBeenCalledExactlyOnceWith(1n);
    expect(chain.payWorkers).toHaveBeenCalledTimes(2);
    expect(done.get("1/1")).toBe(90n);
  });

  it("pays everyone with Desearch and Chutes switched off, and never calls them", async () => {
    vi.stubEnv("DESEARCH_API_KEY", "");
    vi.stubEnv("CHUTES_API_KEY", "");
    const network = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("switched off"));
    const { job, done } = setup(["beitbridge"], ["beitbridge"]);
    expect(await runDaily(job)).toEqual([]);
    expect(done.get("1/1")).toBe(90n);
    expect(network).not.toHaveBeenCalled();
    network.mockRestore();
    vi.unstubAllEnvs();
  });

  it("does nothing more when run again", async () => {
    const { chain, job } = setup(["beitbridge"], ["beitbridge"]);
    await runDaily(job);
    expect(await runDaily(job)).toEqual([]);
    expect(job.forecast).toHaveBeenCalledTimes(1);
    expect(chain.submitForecast).toHaveBeenCalledTimes(1);
    expect(chain.trigger).toHaveBeenCalledTimes(1);
    expect(chain.payWorkers).toHaveBeenCalledTimes(2);
  });

  it.each(["submitForecast", "trigger", "payWorkers"] as const)("carries on after %s fails once", async (step) => {
    const { chain, job, done } = setup(["beitbridge"], ["beitbridge"]);
    chain[step].mockRejectedValueOnce(new Error("connection lost"));
    expect((await runDaily(job))[0]).toContain("connection lost");
    expect(await runDaily(job)).toEqual([]);
    expect(done.get("1/1")).toBe(90n);
    expect(done.size).toBe(1);
  });

  it("finishes payments even if the reply to a transaction was lost", async () => {
    const { chain, job, done } = setup(["beitbridge"], ["beitbridge"]);
    const really = chain.trigger.getMockImplementation()!;
    chain.trigger.mockImplementationOnce(async (id) => {
      await really(id);
      throw new Error("timed out");
    });
    expect(await runDaily(job)).toHaveLength(1);
    expect(chain.trigger).toHaveBeenCalledTimes(1);
    expect(done.get("1/1")).toBe(90n);
  });

  it("keeps the forecast before submitting it", async () => {
    const { chain, job } = setup(["beitbridge"]);
    job.keep.mockRejectedValueOnce(new Error("disk full"));
    expect(await runDaily(job)).toEqual(["beitbridge: disk full"]);
    expect(chain.submitForecast).not.toHaveBeenCalled();
  });

  it("submits nothing when the right forecast is not there yet", async () => {
    const { chain, job } = setup(["beitbridge"], ["beitbridge"]);
    job.forecast.mockRejectedValueOnce(new WrongRun("not yet"));
    expect(await runDaily(job)).toEqual(["beitbridge: not yet"]);
    expect(chain.submitForecast).not.toHaveBeenCalled();
    expect(chain.trigger).not.toHaveBeenCalled();
  });

  it("asks once per city, waits between cities, and one failure does not stop the next", async () => {
    const { chain, job } = setup(["tunis", "beitbridge", "tunis"], ["beitbridge"]);
    job.forecast.mockRejectedValueOnce(new Error("Zeus is down"));
    expect(await runDaily(job)).toEqual(["tunis: Zeus is down"]);
    expect(job.forecast.mock.calls).toEqual([["tunis"], ["beitbridge"]]);
    expect(job.sleep).toHaveBeenCalledExactlyOnceWith(13_000);
    expect(chain.trigger).toHaveBeenCalledExactlyOnceWith(2n);
  });

  it("ignores drafts, ended funds and unknown cities", async () => {
    const { job, funds } = setup(["tunis", "kano", "unknown"]);
    funds[0]!.active = false;
    funds[1]!.endDay = TODAY - 1;
    expect(await runDaily(job)).toEqual([]);
    expect(job.forecast).not.toHaveBeenCalled();
  });

  it("still pays, but reports it, when the wallet is running low on fees", async () => {
    // The fund in an unknown city gets no forecasts, so it can never cost anything.
    const { chain, job, done } = setup(["beitbridge", "unknown"], ["beitbridge"]);
    // One payout to 90 workers and three more forecasts, at 10 gwei.
    const needed = (130_000n + 90n * 80_000n + 3n * 110_000n) * 10n ** 10n;
    chain.fees.mockResolvedValue({ balance: needed - 1n, gasPrice: 10n ** 10n });
    expect(await runDaily(job)).toEqual(["network fees: the forecast wallet is running low. Send it some test TAO."]);
    expect(done.get("1/1")).toBe(90n);
    chain.fees.mockResolvedValue({ balance: needed, gasPrice: 10n ** 10n });
    expect(await runDaily(job)).toEqual([]);
  });

  it("does not pay the fees for a fund bigger than our site accepts, even once someone else has triggered it", async () => {
    const { chain, job, funds } = setup(["beitbridge", "tunis"], ["beitbridge", "tunis"]);
    funds[0]!.workers = 5_000n;
    funds[0]!.payoutCount = 1;
    expect(await runDaily(job)).toEqual([]);
    expect(job.forecast.mock.calls).toEqual([["tunis"]]);
    expect(chain.trigger).toHaveBeenCalledExactlyOnceWith(2n);
    expect(chain.payWorkers.mock.calls.every(([id]) => id === 2n)).toBe(true);
  });

  it("locks in a payout but keeps the money for forecasts, then pays once topped up", async () => {
    const { chain, job, done } = setup(["beitbridge"], ["beitbridge"]);
    chain.fees.mockResolvedValue({ balance: (130_000n + 3n * 110_000n) * 10n ** 10n, gasPrice: 10n ** 10n });
    const problems = await runDaily(job);
    expect(problems.at(-1)).toBe("fund 1 payments: the forecast wallet has too little for this. Send it some test TAO.");
    expect(chain.trigger).toHaveBeenCalledTimes(1);
    expect(chain.payWorkers).not.toHaveBeenCalled();
    chain.fees.mockResolvedValue({ balance: 10n ** 18n, gasPrice: 10n ** 10n });
    expect(await runDaily(job)).toEqual([]);
    expect(done.get("1/1")).toBe(90n);
  });

  it("sends nothing in a dry run", async () => {
    const { chain, job } = setup(["beitbridge"], ["beitbridge"]);
    await runDaily({ ...job, dryRun: true });
    expect(job.forecast).toHaveBeenCalledTimes(1);
    for (const send of [chain.submitForecast, chain.trigger, chain.payWorkers, job.keep]) expect(send).not.toHaveBeenCalled();
  });
});

describe("forecastOtherTowns", () => {
  it("gives every other town a forecast too, and only once", async () => {
    const { chain, job } = setup(["beitbridge"]);
    await runDaily(job);
    await forecastOtherTowns(job);
    await forecastOtherTowns(job);
    expect(chain.submitForecast).toHaveBeenCalledTimes(cityIds.length);
    expect(job.forecast).toHaveBeenCalledTimes(cityIds.length);
  });

  it("goes on after one town fails, but stops when the right forecast is not there yet", async () => {
    const { chain, job } = setup([]);
    job.forecast.mockRejectedValueOnce(new Error("Zeus is busy"));
    await forecastOtherTowns(job);
    expect(chain.submitForecast).toHaveBeenCalledTimes(cityIds.length - 1);
    const early = setup([]);
    early.job.forecast.mockRejectedValue(new WrongRun("not yet"));
    await forecastOtherTowns(early.job);
    expect(early.job.forecast).toHaveBeenCalledTimes(1);
  });

  it("never spends the fees the funds may need", async () => {
    const { chain, job } = setup(["beitbridge"]);
    chain.fees.mockResolvedValue({ balance: 2n * (130_000n + 90n * 80_000n + 3n * 110_000n) * 10n ** 10n, gasPrice: 10n ** 10n });
    await forecastOtherTowns(job);
    expect(job.forecast).not.toHaveBeenCalled();
  });

  it("keeps nothing aside for a fund that is too empty to pay again", async () => {
    const { chain, job, funds } = setup(["beitbridge", "yola"]);
    funds[1]!.balance = 899n; // one short of 90 workers at 10 each
    chain.fees.mockResolvedValue({ balance: (2n * (130_000n + 90n * 80_000n + 6n * 110_000n) + 110_000n) * 10n ** 10n, gasPrice: 10n ** 10n });
    await forecastOtherTowns(job);
    expect(job.forecast).toHaveBeenCalledTimes(cityIds.length);
    funds[1]!.balance = 900n;
    job.forecast.mockClear();
    chain.latestForecastDay.mockResolvedValue(0);
    await forecastOtherTowns(job);
    expect(job.forecast).not.toHaveBeenCalled();
  });
});
