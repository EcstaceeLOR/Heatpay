import { describe, expect, it } from "vitest";
import { requireEnv } from "./env";

describe("requireEnv", () => {
  it("returns the trimmed value", () => {
    expect(requireEnv("A", { A: " x " })).toBe("x");
  });

  it("names the missing setting", () => {
    expect(() => requireEnv("ZEUS_API_KEY", {})).toThrow("ZEUS_API_KEY");
    expect(() => requireEnv("ZEUS_API_KEY", { ZEUS_API_KEY: "  " })).toThrow("ZEUS_API_KEY");
  });
});
