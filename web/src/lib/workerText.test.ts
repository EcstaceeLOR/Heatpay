import { expect, it } from "vitest";
import { chooseLanguage } from "./workerText";

it("starts in English, and keeps the language a worker chose", () => {
  expect(chooseLanguage(undefined, undefined)).toBe("en");
  expect(chooseLanguage("ha", undefined)).toBe("ha");
  expect(chooseLanguage(undefined, "fr")).toBe("fr");
  expect(chooseLanguage("en", "ha")).toBe("en");
  expect(chooseLanguage("xx", "yy")).toBe("en");
  expect(chooseLanguage(["ha"], undefined)).toBe("en");
});
