import { expect, it } from "vitest";
import deployments from "../../../deployments.json";
import { heatPayAddress, testDollarAddress } from "./chain";

it("uses the deployed contracts", () => {
  expect(testDollarAddress).toBe(deployments["945"].TestDollar.address);
  expect(heatPayAddress).toBe(deployments["945"].HeatPay.address);
});
