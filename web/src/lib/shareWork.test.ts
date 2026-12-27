import { afterEach, expect, it, vi } from "vitest";
import { shareWork } from "./shareWork";

afterEach(() => vi.restoreAllMocks());

it("does the work once for people asking at the same time, and separately for other questions", async () => {
  const work = vi.fn(async (n: number) => n * 2);
  const ask = shareWork("Doubling", 1_000, work);
  expect(await Promise.all([ask(1), ask(1), ask(2)])).toEqual([2, 2, 4]);
  expect(work).toHaveBeenCalledTimes(2);
});

it("gives null after a failure, and waits before trying again", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const now = vi.spyOn(Date, "now").mockReturnValue(5_000);
  const work = vi.fn().mockRejectedValueOnce(new Error("out of credit")).mockResolvedValue("done");
  const ask = shareWork("Asking", 1_000, work);
  expect(await ask("a")).toBeNull();
  now.mockReturnValue(5_999);
  expect(await ask("a")).toBeNull();
  expect(work).toHaveBeenCalledTimes(1);
  now.mockReturnValue(6_000);
  expect(await ask("a")).toBe("done");
});
