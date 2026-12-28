import type { Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sendAlerts } from "@/lib/alerts";
import { alertTools } from "@/lib/alertTools";
import { bittensorTestnet, heatPayAddress } from "@/lib/chain";
import { rateLimit } from "@/lib/gas";
import { connectHeatPay } from "@/lib/heatpay";
import { payNow, type PayResult } from "@/lib/payNow";
import { readFund } from "@/lib/readFund";

/** Seconds. Each transaction takes one or two blocks of 12 seconds. */
export const maxDuration = 300;

const perVisitor = rateLimit(10, 3_600_000);
const answer = (status: number, message: string) => Response.json({ message }, { status });

const refusals: Record<Exclude<PayResult, "paid">, [status: number, message: string]> = {
  nothing: [409, "The rule is not met now, so there is nothing to pay."],
  big: [409, "This fund is too big to pay from here. Our morning job pays it if the rule is still met."],
  fees: [503, "Our test money for network fees has run out. Please tell us."],
};

/** One at a time on this server, so two people pressing together do not send the same payment twice. */
let queue: Promise<unknown> = Promise.resolve();

/** Pay a fund whose rule is met, then tell its workers. Anyone may ask, because the contract decides. */
export async function POST(request: Request): Promise<Response> {
  if (request.headers.get("sec-fetch-site") !== "same-origin") return answer(403, "This only works from the HeatPay site.");
  const { fund: id } = ((await request.json().catch(() => null)) ?? {}) as { fund?: unknown };
  if (!Number.isInteger(id) || (id as number) < 1 || (id as number) > 999_999_999) return answer(400, "The request was not complete.");
  const key = process.env.GAS_PRIVATE_KEY?.trim();
  if (!key) return answer(503, "Paying is not switched on here.");
  if (!perVisitor(request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown")) return answer(429, "Too many tries. Please wait an hour.");

  try {
    const turn = queue.then(async () => {
      const fund = await readFund(id as number);
      if (!fund || fund.status !== "active") return "nothing";
      const rpc = process.env.BITTENSOR_RPC_URL?.trim() || bittensorTestnet.rpcUrls.default.http[0]!;
      return payNow(fund, connectHeatPay(heatPayAddress, rpc, privateKeyToAccount(key as Hex)));
    });
    queue = turn.catch(() => {});
    const result = await turn;
    if (result !== "paid") return answer(...refusals[result]);
  } catch (error) {
    console.error("Could not pay:", error instanceof Error ? error.message.split("\n")[0] : error);
    return answer(502, "The payment did not finish. Press the button again, and it carries on without paying anyone twice.");
  }
  // The money has arrived even if this fails. The morning timers try the alerts again.
  if (process.env.ALERTS_PRIVATE_KEY) await sendAlerts(alertTools).catch((error) => console.error("Could not send alerts:", error));
  return answer(200, "Everyone was paid.");
}
