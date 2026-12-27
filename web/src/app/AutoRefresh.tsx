"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Reload the figures now and then, but only while someone is looking. */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) router.refresh(); }, seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}
