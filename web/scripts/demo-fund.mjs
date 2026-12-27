/**
 * Create and pay into a demo fund on the test network, with 20 MADE-UP workers.
 *
 *   npm run demo-fund -- beitbridge
 */
import { readFile } from "node:fs/promises";
import { createPublicClient, createWalletClient, formatEther, http, keccak256, parseAbi, stringToHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bittensorTestnet as chain } from "../src/lib/chain.ts";
import { cityIds, cityKey, heatLimits, isCityId } from "../src/lib/cities.ts";
import { isoDay } from "../src/lib/days.ts";
import { requireEnv } from "../src/lib/env.ts";
import { heatPayAbi } from "../src/lib/heatpay.ts";

const city = process.argv[2] ?? "";
if (!isCityId(city)) throw new Error(`Choose a city: ${cityIds.join(", ")}`);
const WORKERS = 20;
const DAYS = 31;
const AMOUNT = 10_000000n;
const DEPOSIT = AMOUNT * BigInt(WORKERS) * 2n; // two full payouts

const live = JSON.parse(await readFile(new URL("../../deployments.json", import.meta.url), "utf8"))[chain.id];
const account = privateKeyToAccount(/** @type {`0x${string}`} */ (requireEnv("DEPLOYER_PRIVATE_KEY")));
const transport = http(requireEnv("BITTENSOR_RPC_URL"), { retryCount: 5, timeout: 20_000 });
const reader = createPublicClient({ chain, transport });
const wallet = createWalletClient({ account, chain, transport });
const token = { address: live.TestDollar.address, abi: parseAbi(["function mint(address to, uint256 amount)", "function approve(address spender, uint256 amount) returns (bool)"]) };
const pay = { address: live.HeatPay.address, abi: heatPayAbi };
if ((await reader.getChainId()) !== chain.id) throw new Error("This is not the test network.");

/** @param {any} contract @param {string} functionName @param {unknown[]} args */
async function send(contract, functionName, args) {
  const { request, result } = await reader.simulateContract({ account, ...contract, functionName, args });
  const hash = await wallet.writeContract(request);
  if ((await reader.waitForTransactionReceipt({ hash, timeout: 120_000 })).status !== "success") throw new Error(`${functionName} failed: ${hash}`);
  console.log(functionName.padEnd(12), hash);
  return result;
}

const before = await reader.getBalance({ address: account.address });
const today = Number(await reader.readContract({ ...pay, functionName: "today" }));
const end = today + DAYS - 1;
const workers = Array.from({ length: WORKERS }, (_, i) => `0x${keccak256(stringToHex(`heatpay demo ${city} ${today} worker ${i}`)).slice(-40)}`)
  .sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1));

await send(token, "mint", [account.address, DEPOSIT]);
await send(token, "approve", [pay.address, DEPOSIT]);
await send(pay, "createFund", [cityKey(city), today, end, AMOUNT, heatLimits(city, today, end)]);
const id = await reader.readContract({ ...pay, functionName: "fundCount" });
const fund = await reader.readContract({ ...pay, functionName: "getFund", args: [id] });
if (fund.organisation !== account.address || fund.city !== cityKey(city)) throw new Error("Could not find the new fund.");
await send(pay, "addWorkers", [id, workers]);
await send(pay, "activate", [id, DEPOSIT]);
console.log(`fund ${id}: ${city}, ${isoDay(today)} to ${isoDay(end)}, ${WORKERS} made-up workers, cost ${formatEther(before - (await reader.getBalance({ address: account.address })))} test TAO`);
