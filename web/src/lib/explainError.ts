import { BaseError, ContractFunctionRevertedError } from "viem";

/** An error whose message is written for the person using the page. */
export class PlainError extends Error {}

/** Say what went wrong without technical words. */
export function explainError(error: unknown): string {
  if (error instanceof PlainError) return error.message;
  if (error instanceof BaseError && error.walk((cause) => cause instanceof ContractFunctionRevertedError)) {
    return "The network refused this step. If it happens again, go back and start again.";
  }
  return "The network did not answer. Check your internet connection, then carry on.";
}
