import { describe, expect, it, vi } from "vitest";
import { findWarnings, type WarningSearch } from "./warnings";

const day = (iso: string) => Date.parse(iso) / 86_400_000;
const search: WarningSearch = {
  city: "beitbridge", today: day("2026-12-28"), firstDay: day("2026-12-30"), lastDay: day("2027-01-01"), heatExpected: true, limit: 3920,
};
const HOT = "A heatwave is expected in Beitbridge from Wednesday.";
const MILD = "Beitbridge will be cool on Wednesday, with a high of 30C.";
const official = { url: "https://www.weatherzw.org.zw/alert", published_date: "2026-12-28", page_text: HOT };
const news = { url: "https://news.example.com/heat", published_date: "2026-12-27", page_text: MILD };
const answer = (page: number, says: string, quote: string, from: string | null = "2026-12-30", to: string | null = "2027-01-01") => ({ page, answer: says, from, to, quote });

type Fake = { officialPages?: object[]; newsPages?: object[]; answers?: unknown; links?: Record<string, number>; desearch?: number; chutes?: number };
function run({ officialPages = [official], newsPages = [news], answers = [], links = {}, desearch = 200, chutes = 200 }: Fake, change: Partial<WarningSearch> = {}) {
  const get = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("desearch")) return Response.json({ results: JSON.parse(String(init?.body)).include_domains ? officialPages : newsPages }, { status: desearch });
    if (url.includes("chutes")) return Response.json({ choices: [{ message: { content: typeof answers === "string" ? answers : `\`\`\`json\n${JSON.stringify(answers)}\n\`\`\`` } }] }, { status: chutes });
    const status = links[url] ?? 200;
    if (status === 0) throw new Error("no such site");
    return new Response("", { status });
  });
  return { get, result: findWarnings({ ...search, ...change }, { desearchKey: "d", chutesKey: "c", fetch: get as typeof fetch }) };
}

describe("findWarnings", () => {
  it("marks each source as agreeing or not, and only the weather service as official", async () => {
    const answers = [answer(1, "heat", HOT), answer(2, "no heat", MILD)];
    expect(await run({ answers }).result).toMatchObject([
      { site: "weatherzw.org.zw", official: true, verdict: "agrees", quote: HOT },
      { site: "news.example.com", official: false, verdict: "disagrees", quote: MILD },
    ]);
    expect((await run({ answers }, { heatExpected: false }).result).map(({ verdict }) => verdict)).toEqual(["disagrees", "agrees"]);
  });

  it("does not call a look-alike site official", async () => {
    const newsPages = [{ ...official, url: "https://weatherzw.org.zw.example.com/a" }, { ...official, url: "https://fakeweatherzw.org.zw/a" }];
    const result = await run({ officialPages: [], newsPages, answers: [answer(1, "heat", HOT), answer(2, "heat", HOT)] }).result;
    expect(result.map((warning) => warning.official)).toEqual([false, false]);
  });

  it("drops a quote that is not on the page", async () => {
    expect(await run({ answers: [answer(1, "heat", "Extreme heat of 50C will hit Beitbridge.")] }).result).toEqual([]);
  });

  it.each([["earlier", "2026-12-27", "2026-12-29"], ["later", "2027-01-02", "2027-01-04"], ["unknown", null, null]])("drops a page about %s days", async (_, from, to) => {
    expect(await run({ answers: [answer(1, "heat", HOT, from, to)] }).result).toEqual([]);
  });

  it("shows one official page that takes no side, but not a news one", async () => {
    const officialPages = [official, { ...official, url: "https://weatherzw.org.zw/older" }];
    const answers = [answer(1, "unclear", HOT), answer(2, "unclear", HOT), answer(3, "unclear", MILD)];
    expect(await run({ officialPages, answers }).result).toMatchObject([{ url: official.url, verdict: "unclear" }]);
  });

  it.each([[404, 0], [500, 0], [0, 0], [403, 1], [200, 1]])("handles a link that answers %i", async (status, shown) => {
    expect(await run({ links: { [official.url]: status }, answers: [answer(1, "heat", HOT)] }).result).toHaveLength(shown);
  });

  it("never visits addresses that are not ordinary websites", async () => {
    const urls = ["http://127.0.0.1/a", "http://localhost/a", "http://[::1]/a", "http://db.internal/a", "https://a.com:8080/", "file:///etc/passwd", "javascript:alert(1)", 7];
    const { get, result } = run({ officialPages: [], newsPages: urls.map((url) => ({ ...news, url })) });
    expect(await result).toEqual([]);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("does not ask the AI when nothing was found", async () => {
    const { get, result } = run({ officialPages: [], newsPages: [] });
    expect(await result).toEqual([]);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it.each<[string, Fake]>([["Desearch is out of credit", { desearch: 402 }], ["Chutes is down", { chutes: 503 }], ["the AI replies with nonsense", { answers: "I cannot help" }]])("fails when %s, so it is not saved as an empty result", async (_, fake) => {
    await expect(run(fake).result).rejects.toThrow();
  });
});
