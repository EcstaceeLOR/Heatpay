import { defineChain } from "viem";

/** Bittensor's EVM test network. TAO here has no value. */
export const bittensorTestnet = defineChain({
  id: 945,
  name: "Bittensor EVM Testnet",
  nativeCurrency: { name: "Test TAO", symbol: "TAO", decimals: 18 },
  rpcUrls: { default: { http: ["https://test.chain.opentensor.ai"] } },
  testnet: true,
});

/** The live HeatPay contract. A test keeps this the same as deployments.json. */
export const heatPayAddress = "0x5b54d1c28556ff330e602a6ce5fec6aa3f13daf4";
