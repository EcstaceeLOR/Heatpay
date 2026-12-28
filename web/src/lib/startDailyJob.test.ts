import { expect, it, vi } from "vitest";
import { startDailyJob } from "./startDailyJob";

const settings = { CRON_SECRET: "a-long-secret", DAILY_JOB_TOKEN: "token" };
const answer = (status: number) => vi.fn<typeof fetch>(async () => new Response(null, { status }));

it("starts the real job, not a dry run, for our own timer", async () => {
  const github = answer(204);
  expect(await startDailyJob("Bearer a-long-secret", settings, github)).toEqual({ status: 200, message: "Started." });
  const [url, request] = github.mock.calls[0]!;
  expect(url).toBe("https://api.github.com/repos/EcstaceeLOR/Heatpay/actions/workflows/daily.yml/dispatches");
  expect(JSON.parse(request!.body as string)).toEqual({ ref: "main", inputs: { dry_run: "false" } });
});

it.each([[null, settings], ["Bearer wrong", settings], ["Bearer undefined", {}], ["Bearer ", { CRON_SECRET: "" }]])("refuses %s", async (authorization, given) => {
  const github = answer(204);
  expect((await startDailyJob(authorization, given, github)).status).toBe(401);
  expect(github).not.toHaveBeenCalled();
});

it("reports a failure without showing the token", async () => {
  expect(await startDailyJob("Bearer a-long-secret", settings, answer(403))).toEqual({ status: 502, message: "GitHub answered 403." });
  expect((await startDailyJob("Bearer a-long-secret", { CRON_SECRET: "a-long-secret" }, answer(204))).status).toBe(503);
  const broken = vi.fn<typeof fetch>(async () => { throw new Error("token"); });
  expect(await startDailyJob("Bearer a-long-secret", settings, broken)).toEqual({ status: 502, message: "GitHub could not be reached." });
});
