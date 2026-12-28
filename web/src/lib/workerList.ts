import { getAddress, isAddress, type Address } from "viem";

export type Worker = { name: string; phone: string; address: Address };
export type WorkerList = { workers: Worker[]; problems: string[] };

export const MAX_WORKERS = 100;

/**
 * Read a pasted list or CSV file: one worker a line, with a wallet address and, in any order, a
 * name and phone number. A payment to a wrong address cannot be undone, so nothing is guessed.
 */
export function readWorkers(text: string, refused: readonly string[] = []): WorkerList {
  const workers: Worker[] = [];
  const problems: string[] = [];
  const seen = new Map<string, number>();
  const notWorkers = new Set(["0x" + "0".repeat(40), ...refused].map((address) => address.toLowerCase()));

  const lines = text.split(/\r?\n|\r/);
  const heading = lines.findIndex((line) => line.trim());
  lines.forEach((line, i) => {
    if (!line.trim()) return;
    const cells = splitCells(line);
    const wallet = cells.find((cell) => /^0x/i.test(cell));
    if (!wallet) {
      if (i !== heading || /\d/.test(line)) problems.push(`Line ${i + 1} has no wallet address.`);
      return;
    }
    const digits = wallet.slice(2);
    if (!/^[0-9a-f]{40}$/i.test(digits)) {
      problems.push(`Line ${i + 1}: the wallet address must be 0x and then 40 letters or numbers.`);
      return;
    }
    // Capitals inside an address are a check against typing mistakes.
    if (/[a-f]/.test(digits) && /[A-F]/.test(digits) && !isAddress(wallet)) {
      problems.push(`Line ${i + 1}: the wallet address has a typing mistake.`);
      return;
    }
    const address = getAddress(`0x${digits.toLowerCase()}`);
    const key = address.toLowerCase();
    if (notWorkers.has(key)) {
      problems.push(`Line ${i + 1}: this address does not belong to a worker.`);
      return;
    }
    const before = seen.get(key);
    if (before !== undefined) {
      problems.push(`Line ${i + 1} has the same wallet address as line ${before}.`);
      return;
    }
    seen.set(key, i + 1);
    const others = cells.filter((cell) => cell && cell !== wallet);
    const phone = others.find((cell) => /^\+?[\d\s().-]{6,}$/.test(cell)) ?? "";
    workers.push({ name: others.filter((cell) => cell !== phone).join(" ") || `Worker ${workers.length + 1}`, phone, address });
  });
  if (workers.length > MAX_WORKERS) problems.push(`This test version takes up to ${MAX_WORKERS} workers. Your list has ${workers.length}.`);
  return { workers, problems };
}

/** Split on commas, semicolons or tabs, except inside "quotes". */
function splitCells(line: string): string[] {
  return Array.from(line.matchAll(/(?:^|[,;\t]) *("(?:[^"]|"")*"(?= *(?:[,;\t]|$))|[^,;\t]*)/g), ([, cell = ""]) => {
    const quoted = /^"(.*)"$/.exec(cell.trim());
    return (quoted ? quoted[1]!.replaceAll('""', '"') : cell).trim();
  });
}

export const workerLink = (origin: string, fundId: number, address: Address) => `${origin}/w/${fundId}/${address}`;

/** The list as a CSV file with each worker's own link, for the organisation to send out. */
export function linksFile(workers: readonly Worker[], fundId: number, origin: string): string {
  // A leading =, +, - or @ would make a spreadsheet run the cell as a formula.
  const cell = (value: string) => `"${(/^[=+\-@\t]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;
  const rows = workers.map(({ name, phone, address }) => [name, phone, workerLink(origin, fundId, address)].map(cell).join(","));
  return ["\ufeffName,Phone,Link", ...rows, ""].join("\r\n");
}

/** Workers for trying the app. Nobody holds these wallets. */
export function madeUpWorkers(count: number, random = (bytes: Uint8Array) => crypto.getRandomValues(bytes)): string {
  return Array.from({ length: count }, (_, i) => {
    const hex = Array.from(random(new Uint8Array(20)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    return `Made-up worker ${i + 1}, 0x${hex}`;
  }).join("\n");
}
