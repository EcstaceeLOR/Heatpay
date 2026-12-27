/**
 * Replay the Tunis heatwave of August 2026 on the test network, from locking a fund to paying
 * 20 MADE-UP workers. The forecasts are the real archived ones. It uses the separate
 * ReplayHeatPay contract, whose calendar can be set to a past day.
 *
 *   npm run replay             run it
 *   npm run replay -- --save   run it, and show this run on the replay page
 */
import { readFile, writeFile } from "node:fs/promises";
import { createPublicClient, createWalletClient, formatEther, http, keccak256, parseAbi, stringToHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bittensorTestnet as chain } from "../src/lib/chain.ts";
import { cityKey } from "../src/lib/cities.ts";
import { isoDay } from "../src/lib/days.ts";
import { requireEnv } from "../src/lib/env.ts";
import { heatPayAbi, testDollarAbi } from "../src/lib/heatpay.ts";

const WORKERS = 20;
const AMOUNT = 10_000000n;
const DEPOSIT = AMOUNT * BigInt(WORKERS);

/** @param {string} path */
const read = (path) => readFile(new URL(`../../${path}`, import.meta.url));
const event = JSON.parse(String(await read("web/src/data/replay.json")));
const live = JSON.parse(String(await read("deployments.json")))[chain.id];
const account = privateKeyToAccount(/** @type {`0x${string}`} */ (requireEnv("DEPLOYER_PRIVATE_KEY")));
const transport = http(requireEnv("BITTENSOR_RPC_URL"), { retryCount: 5, timeout: 20_000 });
const reader = createPublicClient({ chain, transport, pollingInterval: 1_000 });
const wallet = createWalletClient({ account, chain, transport });
const token = { address: live.TestDollar.address, abi: testDollarAbi };
const pay = { address: live.ReplayHeatPay.address, abi: [...heatPayAbi, ...parseAbi(["function setToday(uint256 day)"])] };
if ((await reader.getChainId()) !== chain.id) throw new Error("This is not the test network.");

const started = Date.now();
const before = await reader.getBalance({ address: account.address });
let nonce = await reader.getTransactionCount({ address: account.address, blockTag: "pending" });

/**
 * Send transactions one after the other without waiting, so they can share a block, then wait for all.
 * The gas limits are fixed because the later ones cannot be estimated until the earlier ones are in.
 * @param {[contract: any, functionName: string, args: unknown[], gas: bigint][]} calls
 */
async function send(...calls) {
  const hashes = [];
  for (const [contract, functionName, args, gas] of calls) {
    hashes.push({ functionName, hash: await wallet.writeContract({ ...contract, functionName, args, gas, nonce: nonce++ }) });
  }
  const done = [];
  for (const { functionName, hash } of hashes) {
    const receipt = await reader.waitForTransactionReceipt({ hash, timeout: 120_000 });
    if (receipt.status !== "success") throw new Error(`${functionName} failed: ${hash}`);
    done.push({ hash, time: Number((await reader.getBlock({ blockNumber: receipt.blockNumber })).timestamp) });
  }
  return done;
}
/** @param {string} text */
const say = (text) => console.log(`${String(Math.round((Date.now() - started) / 1000)).padStart(4)}s  ${text}`);
/** @param {bigint} id */
const spell = async (id) => Number(await reader.readContract({ ...pay, functionName: "spellToPay", args: [id] }));

const city = cityKey(event.town);
const [early, late] = event.forecasts;
const startDay = event.days[0].day;
const endDay = event.days.at(-1).day;
const id = (await reader.readContract({ ...pay, functionName: "fundCount" })) + 1n;
const workers = Array.from({ length: WORKERS }, (_, i) => `0x${keccak256(stringToHex(`heatpay replay worker ${i}`)).slice(-40)}`)
  .sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1));
/** @param {{ day: number, highs: number[], file: string }} forecast @returns {Promise<[any, string, unknown[], bigint]>} */
const submit = async ({ day, highs, file }) => [pay, "submitForecast", [city, day, highs, keccak256(await read(file))], 150_000n];

console.log(`REPLAY of a past event: ${event.town}, ${isoDay(startDay)} to ${isoDay(endDay)}. Test money, made-up workers.\n`);
const steps = [];

const locked = await send(
  [pay, "setToday", [BigInt(early.day)], 80_000n],
  [token, "mint", [account.address, DEPOSIT], 100_000n],
  [token, "approve", [pay.address, DEPOSIT], 80_000n],
  [pay, "createFund", [city, startDay, endDay, AMOUNT, event.days.map((/** @type {{ limit: number }} */ { limit }) => limit)], 500_000n],
  [pay, "addWorkers", [id, workers], 100_000n + 40_000n * BigInt(WORKERS)],
  [pay, "activate", [id, DEPOSIT], 200_000n],
);
const fund = await reader.readContract({ ...pay, functionName: "getFund", args: [id] });
if (fund.organisation !== account.address || fund.status !== 2) throw new Error("Could not find the new fund.");
steps.push({ step: "locked", ...locked.at(-1) });
say(`fund ${id} locked for ${WORKERS} workers`);

steps.push({ step: "forecast", ...(await send(await submit(early)))[0] });
if ((await spell(id)) !== 0) throw new Error("The rule was met a day too early.");
say(`${isoDay(early.day)}: forecast in. The rule is not met, so nothing is paid`);

steps.push({ step: "forecast", ...(await send([pay, "setToday", [BigInt(late.day)], 80_000n], await submit(late)))[1] });
if ((await spell(id)) !== event.firstPaidDay) throw new Error("The rule did not name the expected days.");
say(`${isoDay(late.day)}: forecast in. HEAT RULE MET, from ${isoDay(event.firstPaidDay)}`);

const [unlocked, paid] = await send([pay, "trigger", [id], 180_000n], [pay, "payWorkers", [id, 1n], 100_000n + 90_000n * BigInt(WORKERS)]);
const { workersDone } = await reader.readContract({ ...pay, functionName: "getPayout", args: [id, 1n] });
if (workersDone !== WORKERS) throw new Error(`Only ${workersDone} workers were paid.`);
steps.push({ step: "unlocked", ...unlocked }, { step: "paid", ...paid });
say(`${workersDone} of ${WORKERS} workers paid`);

console.log(`\nCost ${formatEther(before - (await reader.getBalance({ address: account.address })))} test TAO`);
if (process.argv.includes("--save")) {
  const run = { contract: pay.address, fund: Number(id), workers: WORKERS, amount: Number(AMOUNT), steps };
  await writeFile(new URL("../src/data/replay-run.json", import.meta.url), `${JSON.stringify(run, null, 2)}\n`);
  console.log("Saved for the replay page.");
}
