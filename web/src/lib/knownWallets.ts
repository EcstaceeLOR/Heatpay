import type { Address } from "viem";

/** This file stays small, because every visitor to the front page loads it. */
const WALLETS = "heatpay:wallets";
export const TEST_KEY = "heatpay:organisation-key";
const listeners = new Set<() => void>();

const read = (name: string) => {
  try {
    return localStorage.getItem(name);
  } catch {
    return null; // this browser does not allow saving
  }
};

/** The addresses of the wallets this person has connected here, joined by commas. Addresses are public. */
export const knownWallets = () => read(WALLETS) ?? "";
export const hasTestWallet = () => read(TEST_KEY) !== null;

export const readAddresses = (list: string) => list.split(",").filter((each): each is Address => /^0x[0-9a-f]{40}$/i.test(each));

/** Only these wallets from now on. None forgets them all. */
export function setWallets(wallets: Address[]): void {
  try {
    if (wallets.length > 0) localStorage.setItem(WALLETS, wallets.join(","));
    else localStorage.removeItem(WALLETS);
  } catch {
    // Without saving, the person connects again next time.
  }
  for (const listener of listeners) listener();
}

export function addWallet(wallet: Address): void {
  const known = readAddresses(knownWallets());
  if (!known.some((each) => each.toLowerCase() === wallet.toLowerCase())) setWallets([...known, wallet]);
}

export function onKnownWallets(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
