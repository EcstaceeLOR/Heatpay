import { createPublicClient, createWalletClient, http, isAddress, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bittensorTestnet as chain } from "@/lib/chain";
import { GAS_PRICE, gasToOpenFund, rateLimit } from "@/lib/gas";
import { Refused, sendGas, type FeeWallet } from "@/lib/sendGas";
import { MAX_WORKERS } from "@/lib/workerList";

/**
 * Give a new organisation's wallet just enough test TAO to open one fund. The wallet that pays for
 * this holds a little test TAO and nothing else, so that is all a misuse could ever take.
 */
const HOUR = 3_600_000;
/** Each server counts its own visitors. The limit for everyone together is in `sendGas`. */
const perVisitor = rateLimit(4, HOUR);

/** One payment at a time on this server, so two rarely want the same place in the wallet's queue. */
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
    if (!perVisitor(visitor)) throw new Refused(429, "Many funds were opened in the last hour. Please try again later.");

    const turn = queue.then(() => sendGas(connect(key as Hex), address, gasToOpenFund(workers, days) * GAS_PRICE));
    queue = turn.catch(() => {});
    await turn;
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof Refused) return Response.json({ error: error.message }, { status: error.status });
    console.error("Could not send gas:", error instanceof Error ? error.message.split("\n")[0] : error);
    return Response.json({ error: "We could not reach the network. Please try again." }, { status: 502 });
  }
}

function connect(key: Hex): FeeWallet {
  const account = privateKeyToAccount(key);
  const transport = http(process.env.BITTENSOR_RPC_URL?.trim() || undefined, { retryCount: 3, timeout: 20_000 });
  const reader = createPublicClient({ chain, transport });
  const wallet = createWalletClient({ account, chain, transport });
  return {
    address: account.address,
    blockNumber: () => reader.getBlockNumber({ cacheTime: 0 }),
    balance: (address) => reader.getBalance({ address }),
    sent: (address, blockNumber) => reader.getTransactionCount(blockNumber === undefined ? { address, blockTag: "pending" } : { address, blockNumber }),
    send: (to, value) => wallet.sendTransaction({ to, value, gasPrice: GAS_PRICE }),
    confirm: async (hash) => (await reader.waitForTransactionReceipt({ hash, timeout: 60_000 })).status === "success",
    sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
  };
}
