import { defineChain } from "viem";

/** Bittensor's EVM test network. TAO here has no value. */
export const bittensorTestnet = defineChain({
  id: 945,
  name: "Bittensor EVM Testnet",
  nativeCurrency: { name: "Test TAO", symbol: "TAO", decimals: 18 },
  // The setting is only for trying the app against a private copy of the network.
  rpcUrls: { default: { http: [process.env.NEXT_PUBLIC_RPC_URL || "https://test.chain.opentensor.ai"] } },
  testnet: true,
});

/** The live contracts. A test keeps these the same as deployments.json. */
export const heatPayAddress = "0x5b54d1c28556ff330e602a6ce5fec6aa3f13daf4";
export const testDollarAddress = "0x3604dd6729f6f907e23e80c26c851cc122bde4be";
