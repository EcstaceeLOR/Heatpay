/**
 * Deploy one compiled contract to Bittensor's EVM test network.
 *
 *   npm run deploy -- TestDollar
 *
 * Foundry's own `forge script` cannot simulate this network because its blocks have no
 * prevrandao value, so this sends the transaction directly.
 */
import { readFile } from "node:fs/promises";
import { createPublicClient, createWalletClient, formatEther, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bittensorTestnet } from "../src/lib/chain.ts";
import { requireEnv } from "../src/lib/env.ts";

const name = process.argv[2];
if (!/^[A-Za-z0-9]+$/.test(name ?? "")) throw new Error("Usage: npm run deploy -- <ContractName>");

const artifact = JSON.parse(await readFile(new URL(`../../contracts/out/${name}.sol/${name}.json`, import.meta.url), "utf8"));
const account = privateKeyToAccount(/** @type {`0x${string}`} */ (requireEnv("DEPLOYER_PRIVATE_KEY")));
const transport = http(requireEnv("BITTENSOR_RPC_URL"));
const reader = createPublicClient({ chain: bittensorTestnet, transport });
const wallet = createWalletClient({ account, chain: bittensorTestnet, transport });

const chainId = await reader.getChainId();
if (chainId !== bittensorTestnet.id) throw new Error(`Refusing to deploy: chain ${chainId} is not the test network (${bittensorTestnet.id}).`);

const before = await reader.getBalance({ address: account.address });
const hash = await wallet.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode.object, args: [] });
console.log("transaction", hash);

const receipt = await reader.waitForTransactionReceipt({ hash, timeout: 90_000 });
if (receipt.status !== "success" || !receipt.contractAddress) throw new Error("The deployment transaction failed.");
if (!(await reader.getCode({ address: receipt.contractAddress }))) throw new Error("No contract code found after deployment.");

const after = await reader.getBalance({ address: account.address });
console.log("contract   ", receipt.contractAddress);
console.log("block      ", receipt.blockNumber.toString());
console.log("gas used   ", receipt.gasUsed.toString());
console.log("cost       ", formatEther(before - after), "test TAO");
