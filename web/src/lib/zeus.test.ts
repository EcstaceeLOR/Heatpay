import { keccak256, stringToHex } from "viem";
import { describe, expect, it, vi } from "vitest";
import { dayNumber } from "./days";
import { fetchForecast, readForecast, UnusableForecast, WrongRun } from "./zeus";

const START = Date.parse("2026-08-21T00:00:00Z");
const TODAY = dayNumber(new Date(START));
type Change = (reply: ReturnType<typeof makeReply>) => void;

/** 361 hours at 20C, and hotter at 14:00 UTC: 30C on the first day, 31C on the next, and so on. */
function makeReply(start = START) {
  const time: string[] = [];
  const values: (number | null)[] = [];
  for (let i = 0; i <= 360; i++) {
    const at = new Date(start + i * 3_600_000);
    time.push(at.toISOString().replace(".000", ""));
    values.push(at.getUTCHours() === 14 ? 303.15 + dayNumber(at) - TODAY : 293.15);
  }
  return {
    latitude: 36.75,
    longitude: 10.25,
    reference_time: time[0]!,
    hourly_units: { time: "iso8601", "2t": "K" },
    hourly_provenance: { "2t": "miner_rank_1.nc" } as { "2t"?: string } | undefined,
    hourly: { time, "2t": values },
  };
}

function raw(change: Change = () => {}, start = START) {
  const reply = makeReply(start);
  change(reply);
  return JSON.stringify(reply);
}
const at = (lead: number, hour: number) => lead * 24 + hour;

describe("readForecast", () => {
  it("gives the highs for 2 to 7 days ahead", () => {
    const body = raw();
    const forecast = readForecast(body, "tunis", TODAY);
    expect(forecast.day).toBe(TODAY);
    expect(forecast.highs).toEqual([3200, 3300, 3400, 3500, 3600, 3700]);
    expect(forecast.fullHash).toBe(keccak256(stringToHex(body)));
    expect(forecast.provenance).toBe("miner_rank_1.nc");
  });

  it("only looks at 12:00 to 15:00 UTC, as the forecast test did", () => {
    const body = raw((r) => {
      r.hourly["2t"][at(2, 11)] = 320;
      r.hourly["2t"][at(2, 16)] = 320;
      r.hourly["2t"][at(3, 12)] = 313.4;
      r.hourly["2t"][at(4, 15)] = 314.15;
    });
    expect(readForecast(body, "tunis", TODAY).highs.slice(0, 3)).toEqual([3200, 4025, 4100]);
  });

  it("gives exact hundredths, so a high at the limit stays at the limit", () => {
    const body = raw((r) => (r.hourly["2t"][at(2, 14)] = 312.75));
    expect(readForecast(body, "tunis", TODAY).highs[0]).toBe(3960);
  });

  it("refuses any run but today's 00 UTC one", () => {
    expect(() => readForecast(raw(undefined, START + 6 * 3_600_000), "tunis", TODAY)).toThrow(WrongRun);
    expect(() => readForecast(raw(), "tunis", TODAY + 1)).toThrow(WrongRun);
    expect(readForecast(raw(undefined, START + 6 * 3_600_000), "tunis", TODAY, true).highs[0]).toBe(3200);
  });

  const broken: [string, Change][] = [
    ["a missing value", (r) => (r.hourly["2t"][at(5, 13)] = null)],
    ["a missing hour", (r) => (r.hourly.time.splice(at(5, 13), 1), r.hourly["2t"].splice(at(5, 13), 1))],
    ["a short forecast", (r) => (r.hourly.time.splice(100), r.hourly["2t"].splice(100))],
    ["lists of different lengths", (r) => r.hourly["2t"].pop()],
    ["celsius sent as kelvin", (r) => (r.hourly["2t"] = r.hourly["2t"].map(() => 35))],
    ["another unit", (r) => (r.hourly_units["2t"] = "C")],
    ["another place", (r) => (r.latitude = 37)],
    ["a broken start time", (r) => (r.reference_time = "soon")],
  ];
  it.each(broken)("refuses %s", (_, change) => {
    expect(() => readForecast(raw(change), "tunis", TODAY)).toThrow(UnusableForecast);
  });

  it("refuses replies that are not forecasts", () => {
    for (const body of ["", "<html>", "null", "{}", '{"hourly":{}}']) {
      expect(() => readForecast(body, "tunis", TODAY)).toThrow(UnusableForecast);
    }
  });
});

describe("fetchForecast", () => {
  const setup = (...replies: (Response | Error)[]) => {
    const fetcher = vi.fn<typeof fetch>(async () => {
      const next = replies.shift()!;
      if (next instanceof Error) throw next;
      return next;
    });
    const sleep = vi.fn(async () => {});
    return { fetcher, sleep, options: { apiKey: "secret-key", now: () => new Date(START + 9e6), fetcher, sleep } };
  };

  it("asks for the right place and sends the key as a header only", async () => {
    const { fetcher, options } = setup(new Response(raw()));
    expect((await fetchForecast("tunis", options)).highs[0]).toBe(3200);
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe("https://free-api.zeussubnet.com/v1/forecast/point?lat=36.75&lon=10.25&hourly=2t");
    expect(init?.headers).toEqual({ "X-API-Key": "secret-key" });
  });

  it("tries again when Zeus is busy, broken or unreachable", async () => {
    const { fetcher, sleep, options } = setup(new Response("", { status: 429 }), new Response("", { status: 503 }), new TypeError("offline"), new Response(raw()));
    await fetchForecast("tunis", options);
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(sleep.mock.calls).toEqual([[15_000], [30_000], [45_000]]);
  });

  it("gives up after 4 tries", async () => {
    const { fetcher, options } = setup(...Array.from({ length: 9 }, () => new Response("", { status: 500 })));
    await expect(fetchForecast("tunis", options)).rejects.toThrow("Zeus answered with error 500 for tunis.");
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("does not retry a bad key, or show it", async () => {
    const { fetcher, options } = setup(new Response("secret-key is invalid", { status: 401 }));
    const error = await fetchForecast("tunis", options).catch((e: Error) => e);
    expect(String(error)).toContain("error 401");
    expect(String(error)).not.toContain("secret-key");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
