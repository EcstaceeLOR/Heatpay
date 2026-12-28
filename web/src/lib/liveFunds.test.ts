import { expect, it, vi } from "vitest";
import { pack, unpack, type LiveFunds } from "./liveFunds";

vi.mock("next/cache", () => ({ unstable_cache: (work: unknown) => work }));

it("gives back exactly the reading that was stored, large numbers included", () => {
  const live: LiveFunds = {
    readAt: 1,
    funds: [{
      id: 2, organisation: "0x000000000000000000000000000000000000a11c", cityId: "beitbridge", cityName: "Beitbridge", today: 20815, status: "active", startDay: 20814, endDay: 20844,
      amountPerWorker: 10_000_000n, balance: 200_000_000n, workers: 20, limits: [3940, 3920], forecast: { day: 20815, highs: [3985, 4010] },
      soon: { today: null, tomorrow: 3950 }, spellToPay: null, payouts: [{ number: 1, forecastDay: 20815, spellStart: 20817, workersDone: 20, owed: 200_000_000n }],
    }],
  };
  expect(unpack(pack(live))).toEqual(live);
});
