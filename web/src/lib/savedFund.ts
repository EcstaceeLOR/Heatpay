import type { Address, Hex } from "viem";
import { generatePrivateKey, privateKeyToAddress } from "viem/accounts";
import type { CityId } from "./cities.ts";
import { PlainError } from "./explainError.ts";
import { TEST_KEY as KEY } from "./knownWallets.ts";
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
/** Locked funds that were put aside to start another, by number. They keep the workers' links at hand. */
const PAST = "heatpay:past-funds";
const NOT_SAVED = "This browser does not allow saving, so the fund could be lost. Try a normal window, not a private one.";
const listeners = new Set<() => void>();

/** Read something saved. The same text gives the same object, so a page only draws again after a change. */
function reader<T>(name: string, nothing: T): () => T {
  let last = { raw: null as string | null, value: nothing };
  return () => {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(name);
      if (raw !== last.raw) last = { raw, value: raw ? (JSON.parse(raw) as T) : nothing };
    } catch {
      last = { raw, value: nothing };
    }
    return last.value;
  };
}

export const NO_FUNDS: Record<number, SavedFund> = {};
export const getSavedFund = reader<SavedFund | null>(FUND, null);
export const getPastFunds = reader(PAST, NO_FUNDS);

function save(name: string, value: object | null): void {
  if (value) localStorage.setItem(name, JSON.stringify(value));
  else localStorage.removeItem(name);
  for (const listener of listeners) listener();
}

export const saveFund = (fund: SavedFund | null) => save(FUND, fund);

/** Change one of the funds put aside, or remove it with its names and numbers. */
export function savePastFund(id: number, fund: SavedFund | null): void {
  const { [id]: _, ...others } = getPastFunds();
  save(PAST, fund ? { ...others, [id]: fund } : others);
}

/** Keep this fund's list in the browser, and make room for another fund. */
export function putAside(fund: SavedFund): void {
  if (fund.locked && fund.fundId !== null) savePastFund(fund.fundId, fund);
  saveFund(null);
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

let lastTest: { key: Hex | null; address: Address | null } = { key: null, address: null };

/** The address of the wallet made in this browser, if any. */
export function testWallet(): Address | null {
  const key = knownKey();
  if (key !== lastTest.key) {
    let address: Address | null = null;
    try {
      address = key && privateKeyToAddress(key);
    } catch {
      // not a possible key
    }
    lastTest = { key, address };
  }
  return lastTest.address;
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
