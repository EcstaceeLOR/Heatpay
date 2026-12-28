import { BaseError, ChainMismatchError, ContractFunctionRevertedError, InsufficientFundsError } from "viem";

/** An error whose message is written for the person using the page. */
export class PlainError extends Error {}

/** Say what went wrong without technical words. */
export function explainError(error: unknown): string {
  if (error instanceof PlainError) return error.message;
  const codes = codesIn(error);
  if (codes.includes(4001)) return "You said no in your wallet, so nothing was sent.";
  if (codes.includes(-32002)) return "Your wallet is already waiting for an answer. Open it, then try again.";
  if (error instanceof BaseError) {
    if (error.walk((cause) => cause instanceof ChainMismatchError)) return "Your wallet is on a different network. Try again, and let it change to Bittensor EVM Testnet.";
    if (error.walk((cause) => cause instanceof InsufficientFundsError)) return "The wallet does not have enough test TAO for the network's fee.";
    if (error.walk((cause) => cause instanceof ContractFunctionRevertedError)) return "The network refused this step. Reload the page and try again.";
  }
  return "The network did not answer. Check your internet connection, then try again.";
}

/** Wallets give their reasons as numbers, sometimes a few errors deep. */
export function codesIn(error: unknown): unknown[] {
  const codes: unknown[] = [];
  for (let cause = error as { code?: unknown; cause?: unknown } | null | undefined; cause && codes.length < 10; cause = cause.cause as typeof cause) codes.push(cause.code);
  return codes;
}
