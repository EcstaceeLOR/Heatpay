import type { Metadata } from "next";
import { connection } from "next/server";
import { isCityId } from "@/lib/cities";
import { dayNumber } from "@/lib/days";
import { StartFund } from "./StartFund";

export const metadata: Metadata = { title: "Start a fund" };

export default async function StartPage({ searchParams }: { searchParams: Promise<{ town?: string | string[]; fund?: string | string[] }> }) {
  await connection();
  const { town, fund } = await searchParams;
  return <StartFund today={dayNumber(new Date())} town={typeof town === "string" && isCityId(town) ? town : "beitbridge"} again={typeof fund === "string" && /^[1-9]\d{0,8}$/.test(fund) ? Number(fund) : null} />;
}
