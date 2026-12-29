import { createPublicClient, createWalletClient, custom, http, parseEventLogs, type Account, type Address, type ContractFunctionParameters, type Hex, type TransactionReceipt, type Transport } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bittensorTestnet as chain, heatPayAddress, testDollarAddress } from "./chain.ts";
import { PlainError } from "./explainError.ts";
import { GAS_PRICE, GAS_TO_REFUND, gasToOpenFund } from "./gas.ts";
import { heatPayAbi, testDollarAbi } from "./heatpay.ts";
import { findMyFunds, type FundOnNetwork, type MyFund } from "./myFunds.ts";
import { withTimeLimit, type FundChain } from "./openFund.ts";
import { shortAddress, goToTestNetwork, type OwnWallet } from "./ownWallet.ts";

/** A step normally takes one or two blocks of 12 seconds. */
const RECEIPT_LIMIT = 75_000;
const CALL_LIMIT = 90_000;
/** Someone may need a while to find their wallet and read what it asks. */
const PERSON_LIMIT = 600_000;

const heatPay = { address: heatPayAddress, abi: heatPayAbi } as const;
const dollar = { address: testDollarAddress, abi: testDollarAbi } as const;

const network = () => http(undefined, { retryCount: 4, retryDelay: 700, timeout: 20_000 });

/** Act on the network as the organisation, with the wallet kept in this browser. */
export const connectOrganisation = (key: Hex): FundChain => connect(privateKeyToAccount(key), network(), CALL_LIMIT);

/**
 * Act on the network with the organisation's own wallet app. It asks the person to confirm every step.
 * `onAsking` tells the page when the wallet is waiting for them.
 */
export function connectWallet({ address, provider }: OwnWallet, onAsking: (asking: boolean) => void): FundChain {
  return connect({ address, type: "json-rpc" }, custom(provider, { retryCount: 0 }), PERSON_LIMIT, async (send) => {
    await goToTestNetwork(provider);
    const [current] = await createWalletClient({ transport: custom(provider) }).requestAddresses();
    if (current?.toLowerCase() !== address.toLowerCase()) throw new PlainError(`Choose the wallet ${shortAddress(address)} in your wallet app, then carry on.`);
    onAsking(true);
    try {
      return await send();
    } finally {
      onAsking(false);
    }
  });
}

/** What a wallet holds: test dollars, and test TAO for the network's fees. */
export async function readMoney(address: Address): Promise<{ dollars: bigint; tao: bigint }> {
  const reader = createPublicClient({ chain, transport: network() });
  const [dollars, tao] = await Promise.all([reader.readContract({ ...dollar, functionName: "balanceOf", args: [address] }), reader.getBalance({ address })]);
  return { dollars, tao };
}

const FUNDS_AT_ONCE = 50;

/** Every locked fund these wallets opened. The network cannot search by owner, so this looks at each fund. */
export async function readFundsOf(wallets: Address[]): Promise<MyFund[]> {
  const reader = createPublicClient({ chain, transport: http(undefined, { batch: true, retryCount: 4, retryDelay: 700, timeout: 20_000 }) });
  const [count, today] = await Promise.all([reader.readContract({ ...heatPay, functionName: "fundCount" }), reader.readContract({ ...heatPay, functionName: "today" })]);
  const ids = Array.from({ length: Number(count) }, (_, i) => i + 1);
  const funds: FundOnNetwork[] = [];
  while (ids.length > 0) {
    funds.push(...(await Promise.all(ids.splice(0, FUNDS_AT_ONCE).map(async (id) => ({ ...(await reader.readContract({ ...heatPay, functionName: "getFund", args: [BigInt(id)] })), id })))));
  }
  return findMyFunds(funds, wallets, Number(today));
}

function connect(account: Account | { address: Address; type: "json-rpc" }, transport: Transport, limit: number, ask?: (send: () => Promise<Hex>) => Promise<Hex>): FundChain {
  const reader = createPublicClient({ chain, transport: network() });
  const wallet = createWalletClient({ account, chain, transport });

  /** Send a step and wait for the network. A wallet app gets the exact fee, and is never asked about a step that would fail. */
  async function send(step: ContractFunctionParameters): Promise<TransactionReceipt> {
    const write = (gas?: bigint) => wallet.writeContract({ ...step, account, chain, gasPrice: GAS_PRICE, gas } as Parameters<typeof wallet.writeContract>[0]);
    if (!ask) return confirm(write());
    const gas = await reader.estimateContractGas({ ...step, account, gasPrice: GAS_PRICE } as Parameters<typeof reader.estimateContractGas>[0]);
    return confirm(ask(() => write((gas * 11n) / 10n)));
  }

  async function confirm(sent: Promise<Hex>): Promise<TransactionReceipt> {
    const receipt = await reader.waitForTransactionReceipt({ hash: await sent, timeout: RECEIPT_LIMIT });
    if (receipt.status !== "success") throw new PlainError("The network refused this step.");
    return receipt;
  }

  async function ensureBalance(gas: bigint, workers: number, days: number): Promise<void> {
    if ((await reader.getBalance({ address: account.address })) >= gas * GAS_PRICE) return;
    const response = await fetch("/api/gas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address: account.address, workers, days }) });
    if (!response.ok) throw new PlainError(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? "We could not prepare the wallet.");
  }

  return withTimeLimit({
    today: async () => Number(await reader.readContract({ ...heatPay, functionName: "today" })),
    ensureGas: (workers, days) => ensureBalance(gasToOpenFund(workers, days), workers, days),
    testDollars: () => reader.readContract({ ...dollar, functionName: "balanceOf", args: [account.address] }),
    allowance: () => reader.readContract({ ...dollar, functionName: "allowance", args: [account.address, heatPayAddress] }),
    async mint(amount) {
      await send({ ...dollar, functionName: "mint", args: [account.address, amount] });
    },
    async approve(amount) {
      await send({ ...dollar, functionName: "approve", args: [heatPayAddress, amount] });
    },
    isLocked: async (id) => (await reader.readContract({ ...heatPay, functionName: "getFund", args: [BigInt(id)] })).status === 2,
    workerCount: async (id) => Number(await reader.readContract({ ...heatPay, functionName: "workerCount", args: [BigInt(id)] })),
    async createFund(city, startDay, endDay, amount, limits) {
      const receipt = await send({ ...heatPay, functionName: "createFund", args: [city, startDay, endDay, amount, limits] });
      const [created] = parseEventLogs({ abi: heatPayAbi, eventName: "FundCreated", logs: receipt.logs });
      if (!created) throw new PlainError("The network did not say which fund it made.");
      return Number(created.args.fundId);
    },
    async addWorkers(id, workers) {
      await send({ ...heatPay, functionName: "addWorkers", args: [BigInt(id), workers] });
    },
    async activate(id, deposit) {
      await send({ ...heatPay, functionName: "activate", args: [BigInt(id), deposit] });
    },
    unusedMoney: async (id) => (await reader.readContract({ ...heatPay, functionName: "getFund", args: [BigInt(id)] })).balance,
    ensureRefundGas: () => ensureBalance(GAS_TO_REFUND, 0, 0),
    async refund(id) {
      await send({ ...heatPay, functionName: "refund", args: [BigInt(id)] });
    },
  }, limit);
}
