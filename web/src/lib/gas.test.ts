import { afterEach, expect, it, vi } from "vitest";
import { rateLimit } from "./gas";

afterEach(() => vi.restoreAllMocks());

it("allows a few goes for each visitor, then makes them wait", () => {
  const now = vi.spyOn(Date, "now").mockReturnValue(0);
  const allow = rateLimit(2, 1_000);
  expect([allow("a"), allow("a"), allow("a"), allow("b")]).toEqual([true, true, false, true]);
  now.mockReturnValue(1_000);
  expect(allow("a")).toBe(true);
});
