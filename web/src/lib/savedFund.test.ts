import { expect, it } from "vitest";
import { findKey, keyOpens } from "./savedFund";

// A well-known public test key. Never use it for a real wallet.
const KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const WALLET = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";

it("finds the key in a saved file, and nothing in other files", () => {
  expect(findKey(`HeatPay fund 7, Tunis\n\nWallet key: ${KEY}\n`)).toBe(KEY);
  expect(findKey(`Name,Phone,Link\nRudo,,https://pay.example/w/7/${WALLET}`)).toBeNull();
  expect(findKey(`transaction ${KEY}ff`)).toBeNull();
});

it("knows which fund a key is for", () => {
  expect(keyOpens(KEY, WALLET)).toBe(true);
  expect(keyOpens(KEY, "0x52908400098527886E0F7030069857D2E4169EE7")).toBe(false);
  expect(keyOpens(`0x${"0".repeat(64)}`, WALLET)).toBe(false);
});
