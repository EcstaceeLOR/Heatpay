import { countries, getCity, type CityId } from "./cities.ts";

/** Each country's calling code, and whether numbers inside the country start with an extra 0. */
const DIALLING: Record<string, { code: string; zero: boolean }> = {
  Tunisia: { code: "216", zero: false },
  Nigeria: { code: "234", zero: true },
  Niger: { code: "227", zero: false },
  "Burkina Faso": { code: "226", zero: false },
  Egypt: { code: "20", zero: true },
  Sudan: { code: "249", zero: true },
  Greece: { code: "30", zero: false },
  Iraq: { code: "964", zero: true },
  "South Africa": { code: "27", zero: true },
  Zimbabwe: { code: "263", zero: true },
};

/** The number WhatsApp needs: country code first, digits only. A number without one is taken as local to the town. */
export function whatsappNumber(phone: string, city: CityId): string {
  const digits = phone.replace(/\D/g, "");
  if (!digits || phone.trim().startsWith("+")) return digits;
  if (digits.startsWith("00")) return digits.slice(2);
  const { code, zero } = DIALLING[countries[city]]!;
  if (digits.startsWith(code) && digits.length >= code.length + 8) return digits;
  return code + (zero ? digits.replace(/^0/, "") : digits);
}

/** A link that opens WhatsApp with the message written. Without a number, WhatsApp asks who to send it to. */
export function whatsappLink(number: string, text: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

export function invitation({ name, city, dollars, link }: { name: string; city: CityId; dollars: number; link: string }): string {
  return `Hello ${name}, you are on the HeatPay list for ${getCity(city).name}. If unusual heat is forecast, ${dollars} test dollars go to your wallet before it starts.\n\nOpen your own page and tap "Tell me when I am paid":\n${link}\n\nThis is a test. The money has no value.`;
}
