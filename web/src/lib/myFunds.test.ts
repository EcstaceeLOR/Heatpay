import type { Address } from "viem";
import { expect, it } from "vitest";
import { cityKey } from "./cities";
import { findMyFunds, type FundOnNetwork } from "./myFunds";

const ME = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const OTHER = "0x52908400098527886E0F7030069857D2E4169EE7";
const TODAY = 20_816;
const fund = (id: number, more: Partial<FundOnNetwork> = {}): FundOnNetwork => ({ id, organisation: ME, status: 2, city: cityKey("kano"), endDay: TODAY + 10, balance: 70_000_000n, payoutCount: 0, ...more });
const ids = (funds: FundOnNetwork[], wallets: Address[] = [ME]) => findMyFunds(funds, wallets, TODAY).map(({ id }) => id);

it("lists only the locked funds of these wallets, however their address is written", () => {
  const funds = [fund(1), fund(2, { organisation: OTHER }), fund(3, { status: 1 }), fund(4)];
  expect(ids(funds)).toEqual([4, 1]);
  expect(ids(funds, [ME.toLowerCase() as Address, OTHER])).toEqual([4, 2, 1]);
  expect(ids(funds, [])).toEqual([]);
});

it("puts a fund with money to take back first, and an empty one last", () => {
  const funds = [fund(1, { endDay: TODAY - 1 }), fund(2), fund(3, { endDay: TODAY - 1, balance: 0n }), fund(4, { endDay: TODAY })];
  expect(findMyFunds(funds, [ME], TODAY).map(({ id, state }) => [id, state])).toEqual([[1, "over"], [4, "running"], [2, "running"], [3, "finished"]]);
});

it("says what is left and until when", () => {
  const text = (more: Partial<FundOnNetwork>) => findMyFunds([fund(7, more)], [ME], TODAY)[0]!.text;
  expect(text({ payoutCount: 1 })).toBe("70 test dollars left. It has paid for 1 heatwave. It runs until 8 January 2027.");
  expect(text({ balance: 0n, payoutCount: 2 })).toBe("All its money has been paid out. It has paid for 2 heatwaves. It runs until 8 January 2027.");
  expect(text({ endDay: TODAY - 1 })).toBe("This fund has ended. You can take back 70 test dollars.");
});
