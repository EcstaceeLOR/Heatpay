import { expect, it } from "vitest";
import { countries } from "./cities";
import { invitation, whatsappLink, whatsappNumber } from "./whatsapp";

it("puts the country code first", () => {
  expect(whatsappNumber("+263 77 555 0101", "beitbridge")).toBe("263775550101");
  expect(whatsappNumber("00234 803 555 0101", "beitbridge")).toBe("2348035550101");
  expect(whatsappNumber("077 555 0101", "beitbridge")).toBe("263775550101");
  expect(whatsappNumber("0803-555-0101", "kano")).toBe("2348035550101");
  expect(whatsappNumber("2348035550101", "kano")).toBe("2348035550101");
  // In Burkina Faso the first 0 is part of the number.
  expect(whatsappNumber("07 55 01 01", "ouagadougou")).toBe("22607550101");
  expect(whatsappNumber("", "kano")).toBe("");
});

it("knows the calling code of every town's country", () => {
  for (const city of Object.keys(countries) as (keyof typeof countries)[]) expect(whatsappNumber("0755501012", city)).toMatch(/^\d{10,13}$/);
});

it("writes the message into the link, whatever the name holds", () => {
  const text = invitation({ name: "Ann & Co #1", city: "beitbridge", dollars: 10, link: "https://heatpay.test/w/7/0xa1" });
  const link = new URL(whatsappLink("263775550101", text));
  expect(link.pathname).toBe("/263775550101");
  expect(link.searchParams.get("text")).toBe(text);
  expect(text).toContain("https://heatpay.test/w/7/0xa1\n");
});
