import { afterEach, expect, it, vi } from "vitest";
import { availableLanguages, chooseLanguage } from "./workerText";

afterEach(() => vi.unstubAllEnvs());

it("shows workers only the languages a speaker has checked", () => {
  vi.stubEnv("NODE_ENV", "production");
  expect(availableLanguages()).toEqual(["en"]);
  expect(chooseLanguage("fr", "tunis")).toBe("en");
});

it("uses the language asked for, then the town's", () => {
  expect(chooseLanguage("en", "tunis", ["en", "fr"])).toBe("en");
  expect(chooseLanguage(undefined, "tunis", ["en", "fr"])).toBe("fr");
  expect(chooseLanguage("xx", "beitbridge", ["en", "fr"])).toBe("en");
  expect(chooseLanguage(["fr"], null, ["en", "fr"])).toBe("en");
});
