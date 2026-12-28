import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Address } from "viem";
import { alertPath, readSubscription, sendAlerts, signUp, type AlertTools, type SignUp } from "./alerts";
import type { FundReading } from "./fundView";

const TODAY = 20_815;
const [ann, ben] = ["0x00000000000000000000000000000000000000A1", "0x00000000000000000000000000000000000000b2"] as [Address, Address];
const phone = (id: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${id}`, keys: { p256dh: "B".repeat(87), auth: "A".repeat(22) } });
const base: FundReading = {
  id: 7, organisation: ann, cityId: "beitbridge", cityName: "Beitbridge", today: TODAY, status: "active", startDay: TODAY - 1, endDay: TODAY + 28,
  amountPerWorker: 10_000_000n, balance: 0n, workers: 2, limits: [], forecast: null, spellToPay: null, payouts: [],
};
const paid = (workersDone = 2, spellStart = TODAY + 2) => ({ payouts: [{ number: 1, spellStart, workersDone, owed: 20_000_000n }] });

let fund: FundReading | null;
let files: Map<string, SignUp>;
let push: ReturnType<typeof vi.fn<AlertTools["push"]>>;
let tools: AlertTools;
beforeEach(() => {
  fund = base;
  files = new Map();
  push = vi.fn<AlertTools["push"]>(async () => "sent");
  tools = {
    push,
    store: {
      list: async () => [...files.keys()],
      read: vi.fn(async (path) => files.get(path) ?? null),
      save: async (path, value) => { files.set(path, value); },
      remove: async (paths) => { for (const path of paths) files.delete(path); },
    },
    readFund: async () => fund,
    readWorker: async (_, worker) => (worker.toLowerCase() === ann.toLowerCase() ? { index: 0, held: 0n } : worker === ben ? { index: 1, held: 0n } : null),
  };
});
const join = (worker: Address, id: string) => signUp({ fundId: 7, worker, subscription: phone(id), language: "en" }, tools);

describe("signing up", () => {
  it("sends a first alert, then remembers the phone", async () => {
    expect(await join(ann, "ann")).toBe("on");
    expect(push.mock.calls[0]![1]).toMatchObject({ title: "Alerts are on", url: `/w/7/${ann}` });
    expect(files.get(alertPath(7, ann, phone("ann").endpoint))).toMatchObject({ seen: 0, language: "en" });
  });

  it("changes the language of a phone it knows, without another first alert or repeated news", async () => {
    const switchTo = (language: "ha" | "fr") => signUp({ fundId: 7, worker: ann, subscription: phone("ann"), language }, tools);
    await join(ann, "ann");
    expect(await switchTo("fr")).toBe("on");
    fund = { ...base, ...paid() };
    expect(await sendAlerts(tools)).toMatchObject({ sent: 1 });
    expect(push.mock.calls[1]![1]).toMatchObject({ title: "Vous avez été payé. Restez chez vous", lang: "fr" });
    await switchTo("ha");
    expect(await sendAlerts(tools)).toMatchObject({ sent: 0 });
    expect(push).toHaveBeenCalledTimes(2);
    expect([...files.values()]).toMatchObject([{ seen: 1, language: "ha" }]);
  });

  it("stores nothing for a stranger, an ended fund or a phone that takes no messages", async () => {
    expect(await join("0x00000000000000000000000000000000000000c3", "c")).toBe("unknown");
    push.mockResolvedValue("gone");
    expect(await join(ann, "ann")).toBe("refused");
    fund = { ...base, endDay: TODAY - 1 };
    expect(await join(ann, "ann")).toBe("ended");
    fund = null;
    expect(await join(ann, "ann")).toBe("unknown");
    expect(files.size).toBe(0);
  });
});

describe("sending", () => {
  it("tells each paid worker once, with the days to stay home", async () => {
    await join(ann, "ann");
    await join(ben, "ben");
    push.mockClear();
    expect(await sendAlerts(tools)).toEqual({ sent: 0, gone: 0, failed: 0 });

    fund = { ...base, ...paid() };
    expect(await sendAlerts(tools)).toEqual({ sent: 2, gone: 0, failed: 0 });
    expect(push.mock.calls[0]![1]).toEqual({
      title: "You have been paid. Please stay home",
      body: "You have been paid 10 test dollars. The money is in your wallet. Unusual heat is coming in Beitbridge from Wednesday 30 December to Friday 1 January. Please stay home on those days.",
      url: `/w/7/${ann.toLowerCase()}`, tag: "7-1", lang: "en",
    });
    expect(await sendAlerts(tools)).toEqual({ sent: 0, gone: 0, failed: 0 });
    expect(push).toHaveBeenCalledTimes(2);
  });

  it("does not tell a worker who is still waiting for the money", async () => {
    await join(ann, "ann");
    await join(ben, "ben");
    push.mockClear();
    fund = { ...base, ...paid(1) };
    expect(await sendAlerts(tools)).toMatchObject({ sent: 1 });
    fund = { ...base, ...paid(2) };
    expect(await sendAlerts(tools)).toMatchObject({ sent: 1 });
    expect(push.mock.calls.map(([to]) => to.endpoint.at(-1))).toEqual(["n", "n"]);
    expect(new Set(push.mock.calls.map(([to]) => to.endpoint)).size).toBe(2);
  });

  it("does not repeat the news to someone who signs up after being paid, but tells them next time", async () => {
    fund = { ...base, ...paid() };
    await join(ann, "ann");
    expect(await sendAlerts(tools)).toMatchObject({ sent: 0 });
    fund = { ...base, today: TODAY + 14, payouts: [...paid().payouts, { number: 2, spellStart: TODAY + 16, workersDone: 2, owed: 20_000_000n }] };
    expect(await sendAlerts(tools)).toMatchObject({ sent: 1 });
  });

  it("tries again after a failure, and forgets a phone that is gone", async () => {
    await join(ann, "ann");
    fund = { ...base, ...paid() };
    push.mockRejectedValueOnce(new Error("busy"));
    expect(await sendAlerts(tools)).toEqual({ sent: 0, gone: 0, failed: 1 });
    push.mockResolvedValueOnce("gone");
    expect(await sendAlerts(tools)).toEqual({ sent: 0, gone: 1, failed: 0 });
    expect(files.size).toBe(0);
  });

  it("says nothing once the heat is over, opens no files then, and deletes them after the fund", async () => {
    await join(ann, "ann");
    vi.mocked(tools.store.read).mockClear();
    fund = { ...base, ...paid(2, TODAY - 3) };
    expect(await sendAlerts(tools)).toMatchObject({ sent: 0 });
    expect(tools.store.read).not.toHaveBeenCalled();
    fund = { ...base, endDay: TODAY - 15 };
    await sendAlerts(tools);
    expect(files.size).toBe(0);
  });
});

describe("readSubscription", () => {
  it("takes the real push services and nothing else", () => {
    const from = (endpoint: string) => readSubscription({ ...phone("x"), endpoint });
    for (const good of ["https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/x", "https://wns2-par02p.notify.windows.com/w/?token=x"]) expect(from(good)).not.toBeNull();
    for (const bad of ["http://fcm.googleapis.com/x", "https://localhost/x", "https://fcm.googleapis.com.evil.com/x", "https://evil.com/fcm.googleapis.com", "https://fcm.googleapis.com:8443/x", "https://a@fcm.googleapis.com/x", "https://evilpush.apple.com/x", "x"]) expect(from(bad)).toBeNull();
    expect(readSubscription(null)).toBeNull();
    expect(readSubscription({ endpoint: phone("x").endpoint, keys: { p256dh: "short", auth: "A".repeat(22) } })).toBeNull();
  });
});
