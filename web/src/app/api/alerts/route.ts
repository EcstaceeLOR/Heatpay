import { isAddress, type Address } from "viem";
import { alertPath, readSubscription, sendAlerts, signUp } from "@/lib/alerts";
import { alertTools } from "@/lib/alertTools";
import { rateLimit } from "@/lib/gas";
import { isTimer } from "@/lib/startDailyJob";
import { availableLanguages } from "@/lib/workerText";

export const dynamic = "force-dynamic";
/** Seconds. A run with many workers to tell can take a while. */
export const maxDuration = 300;

const perVisitor = rateLimit(20, 3_600_000);
const answer = (status: number, message: string) => Response.json({ message }, { status });

/** Vercel's timer calls this after the daily job, to tell workers they have been paid. */
export async function GET(request: Request): Promise<Response> {
  if (!isTimer(request.headers.get("authorization"), process.env.CRON_SECRET)) return answer(401, "Not allowed.");
  const totals = await sendAlerts(alertTools);
  if (totals.failed > 0) console.error("Some alerts were not sent, and will be tried again:", totals);
  return Response.json(totals, { status: totals.failed > 0 ? 502 : 200 });
}

/** Turn alerts on for one phone. */
export async function POST(request: Request): Promise<Response> {
  const asked = await readRequest(request);
  if (asked instanceof Response) return asked;
  const { fundId, worker, body } = asked;
  const subscription = readSubscription(body.subscription);
  if (!subscription) return answer(400, "This phone's alert details were not complete.");
  const language = availableLanguages().find((known) => known === body.language) ?? "en";
  try {
    const result = await signUp({ fundId, worker, subscription, language }, alertTools);
    if (result === "on") return answer(200, "Alerts are on.");
    return result === "unknown" ? answer(404, "This worker is not on the fund's list.") : answer(410, result === "ended" ? "This fund has ended." : "This phone does not take alerts.");
  } catch (error) {
    console.error("Could not turn alerts on:", error instanceof Error ? error.message.split("\n")[0] : error);
    return answer(502, "That did not work. Please try again.");
  }
}

/** Turn them off again. Only the phone itself knows its endpoint. */
export async function DELETE(request: Request): Promise<Response> {
  const asked = await readRequest(request);
  if (asked instanceof Response) return asked;
  const { fundId, worker, body } = asked;
  if (typeof body.endpoint !== "string") return answer(400, "The request was not complete.");
  await alertTools.store.remove([alertPath(fundId, worker, body.endpoint)]);
  return answer(200, "Alerts are off.");
}

async function readRequest(request: Request): Promise<Response | { fundId: number; worker: Address; body: Record<string, unknown> }> {
  if (request.headers.get("sec-fetch-site") !== "same-origin") return answer(403, "This only works from the HeatPay site.");
  const visitor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!perVisitor(visitor)) return answer(429, "Too many tries. Please wait an hour.");
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const { fund, worker } = body;
  if (!Number.isInteger(fund) || (fund as number) < 1 || (fund as number) > 999_999_999 || typeof worker !== "string" || !isAddress(worker, { strict: false })) {
    return answer(400, "The request was not complete.");
  }
  return { fundId: fund as number, worker, body };
}
