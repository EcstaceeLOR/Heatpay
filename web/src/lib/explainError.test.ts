import { BaseError, ContractFunctionRevertedError, HttpRequestError, UserRejectedRequestError } from "viem";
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

it("explains what a wallet app answers", () => {
  const no = new UserRejectedRequestError(new Error("User rejected the request."));
  expect(explainError(no)).toMatch(/said no/);
  expect(explainError(Object.assign(new Error("outer"), { cause: { code: 4001 } }))).toMatch(/said no/);
  expect(explainError({ code: -32002 })).toMatch(/already waiting/);
  expect(explainError(null)).toMatch(/did not answer/);
});
