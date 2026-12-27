import { afterEach, expect, it, vi } from "vitest";
import { availableLanguages, chooseLanguage } from "./workerText";

afterEach(() => vi.unstubAllEnvs());

it("shows workers only the languages a speaker has checked", () => {
  vi.stubEnv("NODE_ENV", "production");
  expect(availableLanguages()).toEqual(["en"]);
  expect(chooseLanguage("ha", "fr")).toBe("en");
});

it("starts in English, and keeps the language a worker chose", () => {
  const all = ["en", "ha", "fr"] as const;
  expect(chooseLanguage(undefined, undefined, [...all])).toBe("en");
  expect(chooseLanguage(undefined, "ha", [...all])).toBe("ha");
  expect(chooseLanguage("en", "ha", [...all])).toBe("en");
  expect(chooseLanguage("xx", "yy", [...all])).toBe("en");
  expect(chooseLanguage(["ha"], undefined, [...all])).toBe("en");
});
