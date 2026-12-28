import { createHash, timingSafeEqual } from "node:crypto";

const JOB_URL = "https://api.github.com/repos/EcstaceeLOR/Heatpay/actions/workflows/daily.yml/dispatches";

type Settings = { CRON_SECRET?: string; DAILY_JOB_TOKEN?: string };

/**
 * Ask GitHub to start the daily job. The site never holds the forecast wallet's key: its token can
 * only start jobs, and the job is safe to start twice.
 */
export async function startDailyJob(authorization: string | null, settings: Settings, get: typeof fetch = fetch): Promise<{ status: number; message: string }> {
  const token = settings.DAILY_JOB_TOKEN?.trim();
  if (!isTimer(authorization, settings.CRON_SECRET)) return { status: 401, message: "Not allowed." };
  if (!token) return { status: 503, message: "The token is missing." };
  try {
    const response = await get(JOB_URL, {
      method: "POST",
      signal: AbortSignal.timeout(20_000),
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "HeatPay/0.1" },
      body: JSON.stringify({ ref: "main", inputs: { dry_run: "false" } }),
    });
    return response.ok ? { status: 200, message: "Started." } : { status: 502, message: `GitHub answered ${response.status}.` };
  } catch {
    return { status: 502, message: "GitHub could not be reached." };
  }
}

/** Whether a request comes from Vercel's timer, which sends the password it shares with us. */
export function isTimer(authorization: string | null, cronSecret: string | undefined): boolean {
  const secret = cronSecret?.trim();
  return Boolean(secret) && same(authorization ?? "", `Bearer ${secret}`);
}

/** Compare without giving away, by how long it takes, how much of a guess was right. */
function same(a: string, b: string): boolean {
  const hash = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(hash(a), hash(b));
}
