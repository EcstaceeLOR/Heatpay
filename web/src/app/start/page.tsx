import type { Metadata } from "next";
import { connection } from "next/server";
import { dayNumber } from "@/lib/days";
import { StartFund } from "./StartFund";

export const metadata: Metadata = { title: "Start a fund" };

export default async function StartPage() {
  await connection();
  return <StartFund today={dayNumber(new Date())} />;
}
