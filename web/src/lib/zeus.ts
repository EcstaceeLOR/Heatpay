import { keccak256, stringToHex, type Hex } from "viem";
import { getCity, type CityId } from "./cities.ts";
import { dayNumber, isoDay } from "./days.ts";

const ENDPOINT = "https://free-api.zeussubnet.com/v1/forecast/point";
/** The contract's rule looks at the days from 2 to 7 days after the forecast. */
const LEAD_DAYS = [2, 3, 4, 5, 6, 7] as const;
/** The daily high is the hottest of these hours (UTC), exactly as in the forecast test. */
const HOURS = [12, 13, 14, 15] as const;
const ATTEMPTS = 4;

export type SixHighs = [number, number, number, number, number, number];

export type Forecast = {
  /** Date of the forecast, in days since 1970. */
  day: number;
  /** Daily highs from 2 to 7 days later, in hundredths of a degree Celsius. */
  highs: SixHighs;
  /** Hash of the exact response the highs came from. */
  fullHash: Hex;
  /** Zeus's exact response. Keep it, so the hash can be checked. Do not republish it. */
  raw: string;
  /** The subnet miner's forecast that Zeus served. */
  provenance: string | null;
};

/** Zeus answered, but not with a forecast we can use. Never submit anything after this. */
export class UnusableForecast extends Error {}

/** Zeus's latest run is not today's 00 UTC one, which is the only one our rule was tested on. */
export class WrongRun extends UnusableForecast {}

type Reply = {
  latitude: number;
  longitude: number;
  reference_time: string;
  hourly_units: { "2t": string };
  hourly_provenance?: { "2t"?: string };
  hourly: { time: string[]; "2t": (number | null)[] };
};

/** Turn Zeus's reply into the six daily highs. Refuses anything missing or unexpected. */
export function readForecast(raw: string, id: CityId, today: number, anyRun = false): Forecast {
  const city = getCity(id);
  let reply: Reply;
  let times: string[];
  let kelvin: (number | null)[];
  try {
    reply = JSON.parse(raw) as Reply;
    times = reply.hourly.time;
    kelvin = reply.hourly["2t"];
    if (!Array.isArray(times) || !Array.isArray(kelvin)) throw new Error();
  } catch {
    throw new UnusableForecast("Zeus sent a reply we could not read.");
  }

  const run = new Date(reply.reference_time);
  if (Number.isNaN(run.getTime())) throw new UnusableForecast("The forecast has no valid start time.");
  if (!anyRun && run.getTime() !== today * 86_400_000) {
    throw new WrongRun(`Expected the ${isoDay(today)} 00:00 UTC forecast, but Zeus's latest is ${reply.reference_time}.`);
  }
  if (reply.latitude !== city.latitude || reply.longitude !== city.longitude) {
    throw new UnusableForecast(`Zeus answered for ${reply.latitude}, ${reply.longitude}, not ${city.name}.`);
  }
  if (reply.hourly_units?.["2t"] !== "K") throw new UnusableForecast("Expected temperatures in kelvin.");
  if (times.length !== kelvin.length) throw new UnusableForecast("Times and temperatures do not line up.");

  const byTime = new Map(times.map((time, i) => [Date.parse(time), kelvin[i]]));
  const day = dayNumber(run);
  const highs = LEAD_DAYS.map((lead) => {
    const hours = HOURS.map((hour) => {
      const value = byTime.get((day + lead) * 86_400_000 + hour * 3_600_000);
      // -50C to 60C, the range the contract accepts.
      if (typeof value !== "number" || !(value >= 223.15 && value <= 333.15)) {
        throw new UnusableForecast(`Missing or impossible temperature for ${isoDay(day + lead)} ${hour}:00 UTC.`);
      }
      return value;
    });
    return Math.round(Math.max(...hours) * 100) - 27_315;
  }) as SixHighs;

  return { day, highs, fullHash: keccak256(stringToHex(raw)), raw, provenance: reply.hourly_provenance?.["2t"] ?? null };
}

type Options = {
  apiKey: string;
  now?: () => Date;
  /** Accept a run other than today's 00 UTC one. Only for looking, never for submitting. */
  anyRun?: boolean;
  fetcher?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
};

/**
 * Read today's 00 UTC forecast for a city. Retries when Zeus is busy or unreachable.
 * Zeus allows 5 requests a minute, so call this for one city at a time and leave 13 seconds between.
 */
export async function fetchForecast(id: CityId, options: Options): Promise<Forecast> {
  const { apiKey, now = () => new Date(), anyRun = false, fetcher = fetch } = options;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  const { latitude, longitude } = getCity(id);
  const url = `${ENDPOINT}?lat=${latitude}&lon=${longitude}&hourly=2t`;

  let problem = "";
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    if (attempt > 1) await sleep(15_000 * (attempt - 1));
    let status: number;
    let body: string;
    try {
      const reply = await fetcher(url, { headers: { "X-API-Key": apiKey }, signal: AbortSignal.timeout(30_000) });
      status = reply.status;
      body = await reply.text();
    } catch {
      problem = "could not be reached";
      continue;
    }
    if (status === 200) return readForecast(body, id, dayNumber(now()), anyRun);
    problem = `answered with error ${status}`;
    // Asking again will not fix a bad key or a bad request.
    if (status !== 429 && status < 500) break;
  }
  throw new Error(`Zeus ${problem} for ${id}.`);
}
