import { createPublicClient, createWalletClient, http, isAddress, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bittensorTestnet as chain } from "@/lib/chain";
import { GAS_PRICE, gasToOpenFund, rateLimit } from "@/lib/gas";
import { MAX_WORKERS } from "@/lib/workerList";

/**
 * Give a new organisation's wallet just enough test TAO to open one fund. The wallet that pays for
 * this holds a little test TAO and nothing else, so that is all a misuse could ever take.
 */
const HOUR = 3_600_000;
const perVisitor = rateLimit(4, HOUR);
const everyone = rateLimit(20, HOUR);

class Refused extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** One payment at a time, so two never use the same place in the wallet's queue. */
let queue: Promise<unknown> = Promise.resolve();

export async function POST(request: Request): Promise<Response> {
  try {
    if (request.headers.get("sec-fetch-site") !== "same-origin") throw new Refused(403, "This only works from the HeatPay site.");
    const { address, workers, days } = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    const whole = (value: unknown, max: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;
    if (typeof address !== "string" || !isAddress(address, { strict: false }) || !whole(workers, MAX_WORKERS) || !whole(days, 366)) {
      throw new Refused(400, "The request was not complete.");
    }
    const key = process.env.GAS_PRIVATE_KEY?.trim();
    if (!key) throw new Refused(503, "Opening funds is not switched on here.");
    const visitor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    if (!perVisitor(visitor) || !everyone("all")) throw new Refused(429, "Many funds were opened in the last hour. Please try again later.");

    const turn = queue.then(() => topUp(key as Hex, address, gasToOpenFund(workers, days) * GAS_PRICE));
    queue = turn.catch(() => {});
    await turn;
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof Refused) return Response.json({ error: error.message }, { status: error.status });
    console.error("Could not send gas:", error instanceof Error ? error.message.split("\n")[0] : error);
    return Response.json({ error: "We could not reach the network. Please try again." }, { status: 502 });
  }
}

async function topUp(key: Hex, to: Address, needed: bigint) {
  const account = privateKeyToAccount(key);
  const transport = http(process.env.BITTENSOR_RPC_URL?.trim() || undefined, { retryCount: 3, timeout: 20_000 });
  const reader = createPublicClient({ chain, transport });
  const [theirs, ours] = await Promise.all([reader.getBalance({ address: to }), reader.getBalance({ address: account.address })]);
  if (theirs >= needed) return;
  const value = needed - theirs;
  if (ours < value + 100_000n * GAS_PRICE) throw new Refused(503, "Our test money for network fees has run out. Please tell us.");
  const hash = await createWalletClient({ account, chain, transport }).sendTransaction({ to, value, gasPrice: GAS_PRICE });
  const { status } = await reader.waitForTransactionReceipt({ hash, timeout: 60_000 });
  if (status !== "success") throw new Error(`Transfer ${hash} failed.`);
}
