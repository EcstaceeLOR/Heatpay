import { expect, it } from "vitest";
import { readSendLink, sendLinks, WORKERS_PER_CODE, type SendList } from "./sendList";
import { madeUpWorkers, readWorkers } from "./workerList";

const { workers } = readWorkers(`${madeUpWorkers(WORKERS_PER_CODE)}\nAda & Sons, +234 803 555 0101, 0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed\nZoë J. Moyo #2, 077 555 0101, 0x52908400098527886E0F7030069857D2E4169EE7`);
const list: SendList = { fundId: 12, city: "beitbridge", dollars: 10, workers };

it("carries every worker to the phone, in codes small enough to scan", () => {
  const links = sendLinks("https://pay.example", list);
  expect(links).toHaveLength(2);
  const read = links.map((link) => readSendLink(new URL(link).hash)!);
  expect(read[0]).toMatchObject({ fundId: 12, city: "beitbridge", dollars: 10 });
  expect(read.flatMap((part) => part.workers)).toEqual(workers.map((worker) => ({ ...worker, phone: worker.phone.replaceAll(" ", "") })));
});

it("puts nothing about the workers where a server could see it", () => {
  for (const link of sendLinks("https://pay.example", list)) expect(link.split("#")[0]).toBe("https://pay.example/send");
});

it("refuses a link that is not whole", () => {
  const [, link] = sendLinks("https://pay.example", list);
  const { hash } = new URL(link!);
  expect(readSendLink("")).toBeNull();
  expect(readSendLink(hash.replace("beitbridge", "atlantis"))).toBeNull();
  expect(readSendLink(hash.replace(/w=[\w-]{4}/, "w="))).toBeNull();
});
