import { getAddress, toBytes, toHex, type Address, type Hex } from "viem";
import { isCityId, type CityId } from "./cities.ts";
import { MAX_WORKERS, type Worker } from "./workerList.ts";

/** What a phone needs to send workers their links. */
export type SendList = { fundId: number; city: CityId; dollars: number; workers: Worker[] };

/** A code with more workers than this gets too fine for a phone's camera. */
export const WORKERS_PER_CODE = 10;

/**
 * Links that hand the list to the organisation's own phone. Everything is after the #, a part of a
 * link that browsers never send to a server, so we do not receive the names or numbers.
 */
export function sendLinks(origin: string, { fundId, city, dollars, workers }: SendList): string[] {
  const links: string[] = [];
  for (let i = 0; i < workers.length; i += WORKERS_PER_CODE) {
    const parts = new URLSearchParams({ f: String(fundId), c: city, d: String(dollars) });
    for (const { address, phone, name } of workers.slice(i, i + WORKERS_PER_CODE)) {
      parts.append("w", [packAddress(address), phone.replace(/[^\d+]/g, "").replace("+", "00"), name].join("."));
    }
    links.push(`${origin}/send#${parts}`);
  }
  return links;
}

/** Null if the link is not one of ours or was cut short. */
export function readSendLink(hash: string): SendList | null {
  const parts = new URLSearchParams(hash.replace(/^#/, ""));
  const [fundId, dollars, city] = [Number(parts.get("f")), Number(parts.get("d")), parts.get("c") ?? ""];
  if (!Number.isInteger(fundId) || fundId < 1 || !Number.isInteger(dollars) || dollars < 1 || !isCityId(city)) return null;
  const workers = parts.getAll("w").map((text): Worker | null => {
    const [, packed, phone, name] = /^([\w-]{27})\.(\d*)\.(.{1,80})$/s.exec(text) ?? [];
    return packed && name ? { name, phone: phone!.replace(/^00/, "+"), address: unpackAddress(packed) } : null;
  });
  if (workers.length === 0 || workers.length > MAX_WORKERS || workers.includes(null)) return null;
  return { fundId, city, dollars, workers: workers as Worker[] };
}

/** 27 letters in place of 42. */
const packAddress = (address: Address) => btoa(String.fromCharCode(...toBytes(address))).replace("=", "").replaceAll("+", "-").replaceAll("/", "_");
const unpackAddress = (packed: string) =>
  getAddress(toHex(Uint8Array.from(atob(packed.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0))) as Hex);
