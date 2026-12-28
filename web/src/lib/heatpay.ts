import { createPublicClient, createWalletClient, http, parseAbi, type Account, type Address, type Hex } from "viem";
import { bittensorTestnet } from "./chain.ts";
import type { SixHighs } from "./zeus.ts";

export const heatPayAbi = parseAbi([
  "struct Fund { address organisation; uint8 status; uint32 startDay; uint32 endDay; bytes32 city; uint128 amountPerWorker; uint128 balance; uint32 lastSpellEnd; uint32 payoutCount; }",
  "struct Forecast { uint32 day; int16[6] highs; bytes32 fullHash; }",
  "struct Payout { uint32 forecastDay; uint32 spellStart; uint32 workersDone; uint128 owed; }",
  "function fundCount() view returns (uint256)",
  "function today() view returns (uint256)",
  "function getFund(uint256 fundId) view returns (Fund)",
  "function getLatestForecast(bytes32 city) view returns (Forecast)",
  "function getPayout(uint256 fundId, uint256 number) view returns (Payout)",
  "function getLimits(uint256 fundId) view returns (int16[])",
  "function workerCount(uint256 fundId) view returns (uint256)",
  "function refund(uint256 fundId)",
  "function unclaimed(address worker) view returns (uint256)",
  "function workerAt(uint256 fundId, uint256 index) view returns (address)",
  "function spellToPay(uint256 fundId) view returns (uint256)",
  "function createFund(bytes32 city, uint32 startDay, uint32 endDay, uint128 amountPerWorker, int16[] limits) returns (uint256)",
  "function addWorkers(uint256 fundId, address[] workers)",
  "function activate(uint256 fundId, uint128 deposit)",
  "function submitForecast(bytes32 city, uint32 day, int16[6] highs, bytes32 fullHash)",
  "function trigger(uint256 fundId) returns (uint256)",
  "function payWorkers(uint256 fundId, uint256 number) returns (uint256)",
  "event FundCreated(uint256 indexed fundId, address indexed organisation, bytes32 indexed city, uint32 startDay, uint32 endDay, uint128 amountPerWorker)",
  "event PayoutTriggered(uint256 indexed fundId, uint256 indexed number, uint32 forecastDay, uint32 spellStart, uint128 owed)",
  "event WorkerPaid(uint256 indexed fundId, uint256 indexed number, address indexed worker, uint256 amount)",
  "event PaymentFailed(uint256 indexed fundId, uint256 indexed number, address indexed worker, uint256 amount)",
  "error NotForecaster()",
  "error ForecastNotForToday(uint256 given, uint256 today)",
  "error ForecastAlreadySubmitted()",
  "error ImpossibleTemperature(uint256 index, int16 high)",
  "error NoHeatSpell()",
  "error NotEnoughMoney(uint256 balance, uint256 needed)",
  "error NothingToPay()",
  "error WrongStatus(uint8 current)",
]);

export const testDollarAbi = parseAbi([
  "function mint(address to, uint256 amount)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function balanceOf(address owner) view returns (uint256)",
]);

export type Fund = { id: bigint; active: boolean; endDay: number; city: Hex; amountPerWorker: bigint; balance: bigint; payoutCount: number; workers: bigint };

/** What the daily job needs from the chain. */
export type HeatPayChain = {
  today(): Promise<number>;
  funds(): Promise<Fund[]>;
  latestForecastDay(city: Hex): Promise<number>;
  spellToPay(fundId: bigint): Promise<number>;
  workersDone(fundId: bigint, payout: number): Promise<bigint>;
  submitForecast(city: Hex, day: number, highs: SixHighs, fullHash: Hex): Promise<Hex>;
  trigger(fundId: bigint): Promise<Hex>;
  payWorkers(fundId: bigint, payout: number): Promise<Hex>;
  /** What the sending wallet holds, and the price of one unit of gas, both in the smallest unit. */
  fees(): Promise<{ balance: bigint; gasPrice: bigint }>;
};

/** Connect to a HeatPay contract. `account` pays for the transactions. */
export function connectHeatPay(address: Address, rpcUrl: string, account: Account): HeatPayChain {
  const transport = http(rpcUrl, { retryCount: 5, retryDelay: 1_000, timeout: 20_000 });
  const reader = createPublicClient({ chain: bittensorTestnet, transport });
  const wallet = createWalletClient({ chain: bittensorTestnet, transport, account });
  const contract = { address, abi: heatPayAbi } as const;

  async function confirm(hash: Hex): Promise<Hex> {
    const { status } = await reader.waitForTransactionReceipt({ hash, timeout: 120_000 });
    if (status !== "success") throw new Error(`Transaction ${hash} failed.`);
    return hash;
  }

  return {
    today: async () => Number(await reader.readContract({ ...contract, functionName: "today" })),
    async funds() {
      const count = await reader.readContract({ ...contract, functionName: "fundCount" });
      const read = async (id: bigint): Promise<Fund> => {
        const [fund, workers] = await Promise.all([
          reader.readContract({ ...contract, functionName: "getFund", args: [id] }),
          reader.readContract({ ...contract, functionName: "workerCount", args: [id] }),
        ]);
        return { ...fund, id, workers, active: fund.status === 2 };
      };
      const funds: Fund[] = [];
      const ids = Array.from({ length: Number(count) }, (_, i) => BigInt(i + 1));
      while (ids.length > 0) funds.push(...(await Promise.all(ids.splice(0, 10).map(read))));
      return funds;
    },
    latestForecastDay: async (city) => (await reader.readContract({ ...contract, functionName: "getLatestForecast", args: [city] })).day,
    spellToPay: async (id) => Number(await reader.readContract({ ...contract, functionName: "spellToPay", args: [id] })),
    workersDone: async (id, n) => BigInt((await reader.readContract({ ...contract, functionName: "getPayout", args: [id, BigInt(n)] })).workersDone),
    async fees() {
      const [balance, gasPrice] = await Promise.all([reader.getBalance({ address: account.address }), reader.getGasPrice()]);
      return { balance, gasPrice };
    },
    async submitForecast(city, day, highs, fullHash) {
      const { request } = await reader.simulateContract({ ...contract, account, functionName: "submitForecast", args: [city, day, highs, fullHash] });
      return confirm(await wallet.writeContract(request));
    },
    async trigger(id) {
      const { request } = await reader.simulateContract({ ...contract, account, functionName: "trigger", args: [id] });
      return confirm(await wallet.writeContract(request));
    },
    async payWorkers(id, n) {
      const { request } = await reader.simulateContract({ ...contract, account, functionName: "payWorkers", args: [id, BigInt(n)] });
      return confirm(await wallet.writeContract(request));
    },
  };
}
