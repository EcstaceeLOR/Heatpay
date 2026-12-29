import type { Address, Hex } from "viem";
import { cityIds, cityKey, getCity } from "./cities.ts";
import { dollars, longDate } from "./fundView.ts";

const ACTIVE = 2;

export type FundOnNetwork = { id: number; organisation: Address; status: number; city: Hex; endDay: number; balance: bigint; payoutCount: number };

export type MyFund = {
  id: number;
  town: string;
  /** "over" means its last day has passed and its unused money can be taken back. */
  state: "over" | "running" | "finished";
  text: string;
  organisation: Address;
};

const ORDER: MyFund["state"][] = ["over", "running", "finished"];

/** The locked funds these wallets opened: first the ones with money to take back, then the newest. A fund that was never locked holds no money. */
export function findMyFunds(funds: FundOnNetwork[], wallets: Address[], today: number): MyFund[] {
  const mine = new Set(wallets.map((wallet) => wallet.toLowerCase()));
  return funds
    .filter(({ organisation, status }) => status === ACTIVE && mine.has(organisation.toLowerCase()))
    .map((fund) => {
      const city = cityIds.find((id) => cityKey(id) === fund.city);
      const state: MyFund["state"] = fund.endDay >= today ? "running" : fund.balance > 0n ? "over" : "finished";
      return { id: fund.id, town: city ? getCity(city).name : "Unknown town", state, text: describe(fund, state), organisation: fund.organisation };
    })
    .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || b.id - a.id);
}

function describe({ balance, endDay, payoutCount }: FundOnNetwork, state: MyFund["state"]): string {
  if (state === "over") return `This fund has ended. You can take back ${dollars(balance)} test dollars.`;
  if (state === "finished") return "This fund has ended. No money is left in it.";
  const paid = payoutCount > 0 ? ` It has paid for ${payoutCount} ${payoutCount === 1 ? "heatwave" : "heatwaves"}.` : "";
  return `${balance > 0n ? `${dollars(balance)} test dollars left.` : "All its money has been paid out."}${paid} It runs until ${longDate(endDay)}.`;
}
