import { describe, expect, it } from "vitest";
import { linksFile, madeUpWorkers, MAX_WORKERS, readWorkers } from "./workerList";

const A = "0x52908400098527886E0F7030069857D2E4169EE7";
const B = "0xde709f2102306220921060314715629080e2fb77";
const MIXED = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";

describe("readWorkers", () => {
  it("reads names, phones and wallets in any order, from pasted text or a spreadsheet", () => {
    const { workers, problems } = readWorkers(`Name;Phone;Wallet\r\nTendai Moyo;+263 77 555 0101;${A}\r\n\r\n${B}\t0775550102\tRudo\n"Ncube, Sipho",${MIXED}`);
    expect(problems).toEqual([]);
    expect(workers).toEqual([
      { name: "Tendai Moyo", phone: "+263 77 555 0101", address: A },
      { name: "Rudo", phone: "0775550102", address: expect.stringMatching(new RegExp(B, "i")) },
      { name: "Ncube, Sipho", phone: "", address: MIXED },
    ]);
  });

  it("keeps quote marks that are part of a name", () => {
    const names = readWorkers(`Tendai "TJ" Moyo, ${A}\n"Rudo ""Ru"" Dube";${B}`).workers.map(({ name }) => name);
    expect(names).toEqual(['Tendai "TJ" Moyo', 'Rudo "Ru" Dube']);
  });

  it("takes wallet addresses alone", () => {
    expect(readWorkers(`${A}\n${B}`).workers.map(({ name }) => name)).toEqual(["Worker 1", "Worker 2"]);
  });

  it.each([
    ["a missing address", `Tendai, ${A}\nRudo, 0775550102`, "Line 2 has no wallet address."],
    ["a first worker without one", "Rudo, 0775550102", "Line 1 has no wallet address."],
    ["a short address", `Rudo, ${A.slice(0, -1)}`, "Line 1: the wallet address must be 0x and then 40 letters or numbers."],
    ["a mistyped address", `Rudo, ${MIXED.replace("5aAe", "5aAf")}`, "Line 1: the wallet address has a typing mistake."],
    ["the same wallet twice", `Tendai, ${B}\nRudo, ${B.toUpperCase().replace("0X", "0x")}`, "Line 2 has the same wallet address as line 1."],
    ["the empty address", `Rudo, 0x${"0".repeat(40)}`, "Line 1: this address does not belong to a worker."],
  ])("points out %s", (_, text, problem) => {
    expect(readWorkers(text).problems).toEqual([problem]);
  });

  it("refuses our own contracts, and a list that is too long", () => {
    expect(readWorkers(`Rudo, ${A}`, [A.toLowerCase()]).problems).toHaveLength(1);
    expect(readWorkers(madeUpWorkers(MAX_WORKERS)).problems).toEqual([]);
    expect(readWorkers(madeUpWorkers(MAX_WORKERS + 1)).problems).toHaveLength(1);
  });
});

it("writes a links file that a spreadsheet cannot be tricked by", () => {
  const { workers } = readWorkers(`=HYPERLINK("x"), +263775550101, ${A}`);
  expect(linksFile(workers, 3, "https://pay.example")).toBe(`\ufeffName,Phone,Link\r\n"'=HYPERLINK(""x"")","'+263775550101","https://pay.example/w/3/${A}"\r\n`);
});
