/**
 * Run a whole fund on the test network, using MADE-UP forecast numbers for a made-up city.
 *
 *   npm run try-testnet             create, fund, trigger and pay
 *   npm run try-testnet -- refund 1 return fund 1's unused money, once its last day has passed
 *   npm run try-testnet -- whole    all of it with 3 workers, on the replay contract. That is the same
 *                                   code with a calendar we can move, so the refund need not wait.
 *   npm run try-testnet -- refund 2 replay   the same refund, for a fund on the replay contract
 */
import { readFile } from "node:fs/promises";
import { createPublicClient, createWalletClient, formatEther, formatUnits, http, keccak256, parseEther, stringToHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bittensorTestnet as chain } from "../src/lib/chain.ts";
import { requireEnv } from "../src/lib/env.ts";

/** @param {string} path */
const json = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
/** @param {string} name */
const account = (name) => privateKeyToAccount(/** @type {`0x${string}`} */ (requireEnv(name)));
const live = (await json("../../deployments.json"))[chain.id];
const token = { address: live.TestDollar.address, abi: (await json("../../contracts/out/TestDollar.sol/TestDollar.json")).abi };
const whole = process.argv[2] === "whole";
const replay = whole || process.argv[4] === "replay";
const name = replay ? "ReplayHeatPay" : "HeatPay";
const pay = { address: live[name].address, abi: (await json(`../../contracts/out/${name}.sol/${name}.json`)).abi };
const organisation = account("DEPLOYER_PRIVATE_KEY");
const forecaster = replay ? organisation : account("FORECASTER_PRIVATE_KEY");

const transport = http(requireEnv("BITTENSOR_RPC_URL"));
const reader = createPublicClient({ chain, transport });
const wallet = createWalletClient({ chain, transport });

/** @param {any} contract @param {string} functionName @param {unknown[]} args */
const read = (contract, functionName, args = []) => /** @type {Promise<any>} */ (reader.readContract({ ...contract, functionName, args }));

/** @param {`0x${string}`} hash @param {string} label */
async function confirm(hash, label) {
  const receipt = await reader.waitForTransactionReceipt({ hash, timeout: 90_000 });
  if (receipt.status !== "success") throw new Error(`${label} failed: ${hash}`);
  console.log(label.padEnd(18), String(receipt.gasUsed).padStart(8), "gas ", hash);
}

/** @param {any} from @param {any} contract @param {string} functionName @param {unknown[]} args */
async function send(from, contract, functionName, args) {
  const { request } = await reader.simulateContract({ account: from, ...contract, functionName, args });
  await confirm(await wallet.writeContract(request), functionName);
}

/** @param {boolean} ok @param {string} what */
function check(ok, what) {
  if (!ok) throw new Error(`CHECK FAILED: ${what}`);
  console.log("  ok:", what);
}

if ((await reader.getChainId()) !== chain.id) throw new Error("This is not the test network.");

/** @param {bigint} id */
async function refund(id) {
  const { balance, endDay } = await read(pay, "getFund", [id]);
  if (replay) await send(forecaster, pay, "setToday", [endDay + 1]);
  const before = await read(token, "balanceOf", [organisation.address]);
  await send(organisation, pay, "refund", [id]);
  check((await read(token, "balanceOf", [organisation.address])) - before === balance, `${formatUnits(balance, 6)} TESTUSD returned`);
  check((await read(pay, "getFund", [id])).balance === 0n, "the fund is empty");
}

if (process.argv[2] === "refund") {
  await refund(BigInt(process.argv[3] ?? ""));
  process.exit();
}

const started = await reader.getBalance({ address: organisation.address });
if ((await reader.getBalance({ address: forecaster.address })) < parseEther("0.01")) {
  await confirm(await wallet.sendTransaction({ account: organisation, to: forecaster.address, value: parseEther("0.03") }), "fuel forecaster");
}

const WORKERS = whole ? 3 : 101; // 101 is one more than a batch
const AMOUNT = 10_000000n;
const DEPOSIT = whole ? 50_000000n : 1_500_000000n;
if (whole) await send(forecaster, pay, "setToday", [Math.floor(Date.now() / 86_400_000) - 10]);
const today = Number(await read(pay, "today"));
const city = keccak256(stringToHex(`made-up city ${Date.now()}`));
const workers = Array.from({ length: WORKERS }, (_, i) => `0x${keccak256(stringToHex(`${city} worker ${i}`)).slice(-40)}`)
  .sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1));

await send(organisation, token, "mint", [organisation.address, DEPOSIT]);
await send(organisation, token, "approve", [pay.address, DEPOSIT]);
await send(organisation, pay, "createFund", [city, today, today + 4, AMOUNT, Array(5).fill(3500)]);
const id = await read(pay, "fundCount");
check((await read(pay, "getFund", [id])).city === city, `this is fund ${id}`);
await send(organisation, pay, "addWorkers", [id, workers]);
await send(organisation, pay, "activate", [id, DEPOSIT]);

check((await read(pay, "spellToPay", [id])) === 0n, "nothing to pay before a forecast");
await send(forecaster, pay, "submitForecast", [city, today, [3800, 3900, 4000, 3000, 3000, 3000], keccak256(stringToHex("made-up forecast"))]);
check((await read(pay, "spellToPay", [id])) === BigInt(today + 2), "the contract found the hot spell itself");
await send(organisation, pay, "trigger", [id]);
for (let paid = 0; paid < WORKERS; paid += 100) await send(organisation, pay, "payWorkers", [id, 1n]);

const balances = [];
for (let i = 0; i < WORKERS; i += 10) balances.push(...(await Promise.all(workers.slice(i, i + 10).map((w) => read(token, "balanceOf", [w])))));
check(balances.every((b) => b === AMOUNT), `all ${WORKERS} workers were paid exactly ${formatUnits(AMOUNT, 6)} TESTUSD`);
const fund = await read(pay, "getFund", [id]);
check(fund.balance === DEPOSIT - AMOUNT * BigInt(WORKERS), `${formatUnits(fund.balance, 6)} TESTUSD left unused`);
const refused = await reader.simulateContract({ account: organisation, ...pay, functionName: "refund", args: [id] }).then(() => false, (e) => /FundNotEnded/.test(String(e)));
check(refused, "a refund before the end date is refused");
if (whole) await refund(id);
console.log("cost", formatEther(started - (await reader.getBalance({ address: organisation.address }))), "test TAO");
if (!whole) console.log(`refund from ${new Date((today + 5) * 86_400_000).toISOString().slice(0, 10)} (UTC): npm run try-testnet -- refund ${id}`);
