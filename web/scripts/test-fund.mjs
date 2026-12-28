/**
 * Try the whole thing with real people's phones: a fund for a MADE-UP town, paid by a MADE-UP forecast.
 * The payments and alerts are real, on the test network.
 *
 *   npm run test-fund -- open ../.local/friends.txt   one person a line: name, phone, wallet address
 *   npm run test-fund -- pay 4                        once everyone has turned their alerts on
 */
import { readFile, writeFile } from "node:fs/promises";
import { createPublicClient, createWalletClient, formatEther, formatUnits, http, keccak256, parseAbi, parseEther, stringToHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bittensorTestnet as chain, heatPayAddress, testDollarAddress } from "../src/lib/chain.ts";
import { cityIds, cityKey } from "../src/lib/cities.ts";
import { requireEnv } from "../src/lib/env.ts";
import { heatPayAbi } from "../src/lib/heatpay.ts";
import { linksFile, readWorkers } from "../src/lib/workerList.ts";

const SITE = "https://heatpay-one.vercel.app";
const DAYS = 14;
const AMOUNT = 10_000000n;
/** Hundredths of a degree: three days over the limit, then three under it. */
const LIMIT = 3500;
const FORECAST = [3800, 3900, 4000, 3000, 3000, 3000];

const [action, given] = process.argv.slice(2);
/** @param {string} name */
const account = (name) => privateKeyToAccount(/** @type {`0x${string}`} */ (requireEnv(name)));
const organisation = account("DEPLOYER_PRIVATE_KEY");
const forecaster = account("FORECASTER_PRIVATE_KEY");
const transport = http(requireEnv("BITTENSOR_RPC_URL"), { retryCount: 5, timeout: 20_000 });
const reader = createPublicClient({ chain, transport });
const wallet = createWalletClient({ chain, transport });
const pay = { address: heatPayAddress, abi: heatPayAbi };
const token = { address: testDollarAddress, abi: parseAbi(["function mint(address to, uint256 amount)", "function approve(address spender, uint256 amount) returns (bool)", "function balanceOf(address) view returns (uint256)"]) };
if ((await reader.getChainId()) !== chain.id) throw new Error("This is not the test network.");

/** @param {any} contract @param {string} functionName @param {unknown[]} args */
const read = (contract, functionName, args = []) => /** @type {Promise<any>} */ (reader.readContract({ ...contract, functionName, args }));
/** @param {any} from @param {any} contract @param {string} functionName @param {unknown[]} args */
async function send(from, contract, functionName, args) {
  const { request } = await reader.simulateContract({ account: from, ...contract, functionName, args });
  const hash = await wallet.writeContract(request);
  if ((await reader.waitForTransactionReceipt({ hash, timeout: 120_000 })).status !== "success") throw new Error(`${functionName} failed: ${hash}`);
  console.log(functionName.padEnd(15), hash);
}

const before = await reader.getBalance({ address: organisation.address });
if (action === "open") {
  const { workers, problems } = readWorkers(await readFile(given ?? "", "utf8"), [heatPayAddress, testDollarAddress]);
  if (problems.length || !workers.length) throw new Error(`Fix the list first:\n${problems.join("\n") || "It is empty."}`);
  if (before < parseEther("0.03")) throw new Error("The organisation's wallet needs more test TAO.");
  const deposit = AMOUNT * BigInt(workers.length);
  const today = Number(await read(pay, "today"));
  const town = keccak256(stringToHex(`made-up town ${Date.now()}`));
  await send(organisation, token, "mint", [organisation.address, deposit]);
  await send(organisation, token, "approve", [pay.address, deposit]);
  await send(organisation, pay, "createFund", [town, today, today + DAYS - 1, AMOUNT, Array(DAYS).fill(LIMIT)]);
  const id = Number(await read(pay, "fundCount"));
  if ((await read(pay, "getFund", [BigInt(id)])).city !== town) throw new Error("Could not find the new fund.");
  const addresses = workers.map(({ address }) => address).sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1));
  await send(organisation, pay, "addWorkers", [BigInt(id), addresses]);
  await send(organisation, pay, "activate", [BigInt(id), deposit]);
  const file = new URL(`../../.local/test-fund-${id}-links.csv`, import.meta.url);
  await writeFile(file, linksFile(workers, id, SITE));
  console.log(`\nFund ${id} is open for ${workers.length} people. Send each person their own link, saved in .local/test-fund-${id}-links.csv`);
  console.log(`When their alerts are on: npm run test-fund -- pay ${id}`);
} else if (action === "pay") {
  const id = BigInt(given ?? "");
  const { city, payoutCount } = await read(pay, "getFund", [id]);
  if (cityIds.some((name) => cityKey(name) === city)) throw new Error("This fund is for a real town. Only a real forecast may pay it.");
  if (payoutCount === 0) {
    const today = Number(await read(pay, "today"));
    if ((await read(pay, "getLatestForecast", [city])).day !== today) await send(forecaster, pay, "submitForecast", [city, today, FORECAST, keccak256(stringToHex("made-up forecast"))]);
    await send(organisation, pay, "trigger", [id]);
  }
  const count = Number(await read(pay, "workerCount", [id]));
  while ((await read(pay, "getPayout", [id, 1n])).workersDone < count) await send(organisation, pay, "payWorkers", [id, 1n]);
  for (let i = 0; i < count; i++) {
    const worker = await read(pay, "workerAt", [id, BigInt(i)]);
    console.log(`  ${worker} now has ${formatUnits(await read(token, "balanceOf", [worker]), 6)} test dollars`);
  }
  const alerts = await fetch(`${SITE}/api/alerts`, { headers: { authorization: `Bearer ${requireEnv("CRON_SECRET")}` } });
  console.log("alerts:", alerts.status, await alerts.text());
} else {
  throw new Error("Use: open <file>, or pay <fund number>");
}
console.log("network fees:", formatEther(before - (await reader.getBalance({ address: organisation.address }))), "test TAO");
