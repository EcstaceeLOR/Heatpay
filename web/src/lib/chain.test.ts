import { expect, it } from "vitest";
import deployments from "../../../deployments.json";
import { heatPayAddress } from "./chain";

it("uses the deployed contract", () => {
  expect(heatPayAddress).toBe(deployments["945"].HeatPay.address);
});
