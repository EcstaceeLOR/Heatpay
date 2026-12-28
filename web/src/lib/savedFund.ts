import type { Address, Hex } from "viem";
import { generatePrivateKey, privateKeyToAddress } from "viem/accounts";
import type { CityId } from "./cities.ts";
import { PlainError } from "./explainError.ts";
import type { Worker } from "./workerList.ts";

/**
 * The fund being opened, kept in this browser only. It lets a closed page carry on where it stopped,
 * and it is the only place the workers' names and phone numbers are.
 */
export type SavedFund = {
  city: CityId;
  days: number;
  /** Whole test dollars for each worker. */
  dollars: number;
  times: number;
  workers: Worker[];
  fundId: number | null;
  locked: boolean;
  /** The organisation's own wallet, when it pays with one. Otherwise the wallet made in this browser pays. */
  wallet?: Address;
  /** Wallets of the workers whose WhatsApp message has been opened, so nobody is missed or asked twice. */
  invited?: Address[];
};

const FUND = "heatpay:fund";
const KEY = "heatpay:organisation-key";
const NOT_SAVED = "This browser does not allow saving, so the fund could be lost. Try a normal window, not a private one.";
const listeners = new Set<() => void>();
let last: { raw: string | null; value: SavedFund | null } = { raw: null, value: null };

export function getSavedFund(): SavedFund | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(FUND);
    if (raw !== last.raw) last = { raw, value: raw ? (JSON.parse(raw) as SavedFund) : null };
  } catch {
    last = { raw, value: null };
  }
  return last.value;
}

export function saveFund(fund: SavedFund | null): void {
  if (fund) localStorage.setItem(FUND, JSON.stringify(fund));
  else localStorage.removeItem(FUND);
  for (const listener of listeners) listener();
}

export function onSavedFund(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** The key this browser already has, if any. */
export function knownKey(): Hex | null {
  try {
    return localStorage.getItem(KEY) as Hex | null;
  } catch {
    return null;
  }
}

/** Find the key in a saved key file. */
export function findKey(text: string): Hex | null {
  return (/\b0x[0-9a-f]{64}\b/i.exec(text)?.[0] ?? null) as Hex | null;
}

export function keyOpens(key: Hex, organisation: Address): boolean {
  try {
    return privateKeyToAddress(key).toLowerCase() === organisation.toLowerCase();
  } catch {
    return false; // not a possible key
  }
}

/** The organisation's wallet key, made on first use. Fails if the browser will not keep it. */
export function organisationKey(): Hex {
  const known = knownKey();
  if (known) return known;
  const key = generatePrivateKey();
  try {
    localStorage.setItem(KEY, key);
  } catch {
    throw new PlainError(NOT_SAVED);
  }
  if (localStorage.getItem(KEY) !== key) throw new PlainError(NOT_SAVED);
  return key;
}
