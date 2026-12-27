import { defineChain } from "viem";

/** Bittensor's EVM test network. TAO here has no value. */
export const bittensorTestnet = defineChain({
  id: 945,
  name: "Bittensor EVM Testnet",
  nativeCurrency: { name: "Test TAO", symbol: "TAO", decimals: 18 },
  rpcUrls: { default: { http: ["https://test.chain.opentensor.ai"] } },
  testnet: true,
});
