import { createPublicClient, createWalletClient, http, parseEventLogs, type Hex, type TransactionReceipt } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bittensorTestnet as chain, heatPayAddress, testDollarAddress } from "./chain.ts";
import { GAS_PRICE, gasToOpenFund } from "./gas.ts";
import { heatPayAbi, testDollarAbi } from "./heatpay.ts";
import type { FundChain } from "./openFund.ts";

const heatPay = { address: heatPayAddress, abi: heatPayAbi } as const;
const dollar = { address: testDollarAddress, abi: testDollarAbi } as const;

/** Act on the network as the organisation, with the wallet kept in this browser. */
export function connectOrganisation(key: Hex): FundChain {
  const account = privateKeyToAccount(key);
  const transport = http(undefined, { retryCount: 4, retryDelay: 700, timeout: 20_000 });
  const reader = createPublicClient({ chain, transport });
  const wallet = createWalletClient({ account, chain, transport });

  async function confirm(sent: Promise<Hex>): Promise<TransactionReceipt> {
    const receipt = await reader.waitForTransactionReceipt({ hash: await sent, timeout: 120_000 });
    if (receipt.status !== "success") throw new Error("The network refused this step.");
    return receipt;
  }
  const options = { account, gasPrice: GAS_PRICE } as const;

  return {
    today: async () => Number(await reader.readContract({ ...heatPay, functionName: "today" })),
    async ensureGas(workers, days) {
      // A part-finished fund has already spent some, so only ask when little is left.
      const enough = (gasToOpenFund(workers, days) * GAS_PRICE * 9n) / 10n;
      if ((await reader.getBalance({ address: account.address })) >= enough) return;
      const response = await fetch("/api/gas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address: account.address, workers, days }) });
      if (!response.ok) throw new Error(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? "We could not prepare the wallet.");
    },
    testDollars: () => reader.readContract({ ...dollar, functionName: "balanceOf", args: [account.address] }),
    allowance: () => reader.readContract({ ...dollar, functionName: "allowance", args: [account.address, heatPayAddress] }),
    async mint(amount) {
      await confirm(wallet.writeContract({ ...dollar, ...options, functionName: "mint", args: [account.address, amount] }));
    },
    async approve(amount) {
      await confirm(wallet.writeContract({ ...dollar, ...options, functionName: "approve", args: [heatPayAddress, amount] }));
    },
    isLocked: async (id) => (await reader.readContract({ ...heatPay, functionName: "getFund", args: [BigInt(id)] })).status === 2,
    workerCount: async (id) => Number(await reader.readContract({ ...heatPay, functionName: "workerCount", args: [BigInt(id)] })),
    async createFund(city, startDay, endDay, amount, limits) {
      const receipt = await confirm(wallet.writeContract({ ...heatPay, ...options, functionName: "createFund", args: [city, startDay, endDay, amount, limits] }));
      const [created] = parseEventLogs({ abi: heatPayAbi, eventName: "FundCreated", logs: receipt.logs });
      if (!created) throw new Error("The network did not say which fund it made.");
      return Number(created.args.fundId);
    },
    async addWorkers(id, workers) {
      await confirm(wallet.writeContract({ ...heatPay, ...options, functionName: "addWorkers", args: [BigInt(id), workers] }));
    },
    async activate(id, deposit) {
      await confirm(wallet.writeContract({ ...heatPay, ...options, functionName: "activate", args: [BigInt(id), deposit] }));
    },
  };
}
