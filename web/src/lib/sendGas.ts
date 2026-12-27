import { BaseError, type Address, type Hex } from "viem";
import { GAS_PRICE } from "./gas.ts";

/** One hour of blocks, at 12 seconds each. */
const BLOCKS_AN_HOUR = 300n;
/** The most payments the fee wallet makes in an hour. */
export const MOST_AN_HOUR = 30;
const ATTEMPTS = 3;

/** What sending needs from the network. */
export type FeeWallet = {
  address: Address;
  blockNumber(): Promise<bigint>;
  balance(address: Address): Promise<bigint>;
  /** How many payments a wallet has ever sent, counting waiting ones, or up to a past block. */
  sent(address: Address, block?: bigint): Promise<number>;
  send(to: Address, value: bigint): Promise<Hex>;
  /** Wait until the payment is in a block. False if it failed. */
  confirm(hash: Hex): Promise<boolean>;
  sleep(ms: number): Promise<void>;
};

/** A reason we can show to the visitor. */
export class Refused extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/**
 * Bring a wallet up to the test TAO it needs. The site can run on several servers that do not know
 * about each other, so the hourly limit is counted on the network, where they all see the same.
 */
export async function sendGas(wallet: FeeWallet, to: Address, needed: bigint): Promise<void> {
  const latest = await wallet.blockNumber();
  const hourAgo = latest > BLOCKS_AN_HOUR ? latest - BLOCKS_AN_HOUR : 0n;
  for (let attempt = 1; ; attempt++) {
    const [theirs, ours, sent, sentBefore] = await Promise.all([
      wallet.balance(to), wallet.balance(wallet.address), wallet.sent(wallet.address), wallet.sent(wallet.address, hourAgo),
    ]);
    if (theirs >= needed) return;
    if (sent - sentBefore >= MOST_AN_HOUR) throw new Refused(429, "Many funds were opened in the last hour. Please try again later.");
    const value = needed - theirs;
    if (ours < value + 100_000n * GAS_PRICE) throw new Refused(503, "Our test money for network fees has run out. Please tell us.");

    let hash: Hex;
    try {
      hash = await wallet.send(to, value);
    } catch (error) {
      if (attempt === ATTEMPTS || !lostItsPlace(error)) throw error;
      await wallet.sleep(1_000 * attempt);
      continue;
    }
    if (!(await wallet.confirm(hash))) throw new Error(`Transfer ${hash} failed.`);
    return;
  }
}

/** Another server took the same place in the wallet's queue, so the network never accepted this payment. */
function lostItsPlace(error: unknown): boolean {
  return error instanceof BaseError && /nonce|underpriced|already (known|imported)|priority is too low/i.test(error.details);
}
