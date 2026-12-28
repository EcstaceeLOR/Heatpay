import { startDailyJob } from "@/lib/startDailyJob";

export const dynamic = "force-dynamic";

/** Vercel's timer calls this. It starts the daily job on GitHub, which skips its own timer at times. */
export async function GET(request: Request): Promise<Response> {
  const { status, message } = await startDailyJob(request.headers.get("authorization"), process.env);
  if (status >= 500) console.error("Daily job not started:", message);
  return Response.json({ message }, { status });
}
