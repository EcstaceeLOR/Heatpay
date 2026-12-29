import { beforeEach, expect, it, vi } from "vitest";
import { addWallet, knownWallets, readAddresses, setWallets } from "./knownWallets";
import { getPastFunds, getSavedFund, putAside, saveFund, savePastFund, testWallet, type SavedFund } from "./savedFund";

// A well-known public test key. Never use it for a real wallet.
const KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const WALLET = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const fund: SavedFund = { city: "kano", days: 90, dollars: 10, times: 2, workers: [{ name: "Rudo Example", phone: "", address: WALLET }], fundId: 7, locked: true };

beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (name: string) => saved.get(name) ?? null, setItem: (name: string, value: string) => saved.set(name, value), removeItem: (name: string) => saved.delete(name) });
});

it("keeps a locked fund's list when another fund is started", () => {
  saveFund(fund);
  putAside(fund);
  expect(getSavedFund()).toBeNull();
  putAside({ ...fund, fundId: 9 });
  expect(getPastFunds()).toEqual({ 7: fund, 9: { ...fund, fundId: 9 } });
  expect(getPastFunds()).toBe(getPastFunds());
});

it("removes one fund's names and leaves the others", () => {
  putAside(fund);
  putAside({ ...fund, fundId: 9 });
  savePastFund(7, null);
  expect(Object.keys(getPastFunds())).toEqual(["9"]);
});

it("does not list a fund that was never locked", () => {
  putAside({ ...fund, locked: false });
  expect(getPastFunds()).toEqual({});
});

it("remembers connected wallets once each, and forgets them", () => {
  addWallet(WALLET);
  addWallet(WALLET.toLowerCase() as typeof WALLET);
  addWallet("0x52908400098527886E0F7030069857D2E4169EE7");
  expect(readAddresses(knownWallets())).toEqual([WALLET, "0x52908400098527886E0F7030069857D2E4169EE7"]);
  setWallets([]);
  expect(knownWallets()).toBe("");
  expect(readAddresses("nonsense,0x12")).toEqual([]);
});

it("knows the address of this browser's test wallet", () => {
  expect(testWallet()).toBeNull();
  localStorage.setItem("heatpay:organisation-key", KEY);
  expect(testWallet()).toBe(WALLET);
  localStorage.setItem("heatpay:organisation-key", "broken");
  expect(testWallet()).toBeNull();
});
