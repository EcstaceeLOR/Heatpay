import { BaseError, ContractFunctionRevertedError, HttpRequestError } from "viem";
import { expect, it } from "vitest";
import { explainError, PlainError } from "./explainError";
import { heatPayAbi } from "./heatpay";

it("explains errors in plain words", () => {
  const refused = new ContractFunctionRevertedError({ abi: heatPayAbi, functionName: "activate" });
  expect(explainError(new BaseError("Execution failed", { cause: refused }))).toMatch(/refused/);
  expect(explainError(new HttpRequestError({ url: "https://node.example" }))).toMatch(/did not answer/);
  expect(explainError(new TypeError("Failed to fetch"))).toMatch(/did not answer/);
  expect(explainError(new PlainError("Our test money has run out."))).toBe("Our test money has run out.");
});
