"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "./fund.module.css";

/** For a fund whose rule is met now, so nobody has to wait for our morning check. */
export function PayNow({ fundId }: { fundId: number }) {
  const router = useRouter();
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState("");
  const press = async () => {
    setWorking(true);
    setProblem("");
    try {
      const response = await fetch("/api/pay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fund: fundId }) });
      if (!response.ok) setProblem(((await response.json().catch(() => null)) as { message?: string } | null)?.message ?? "That did not work. Please try again.");
    } catch {
      setProblem("The answer did not reach this page. Wait a moment, because the payment may still have gone through.");
    }
    setWorking(false);
    router.refresh();
  };
  return (
    <section className={styles.takeBack}>
      <h2>The workers can be paid now</h2>
      <div>
        <p>Anyone can ask for this, and the contract checks the rule. Make sure your workers have opened their links first, so their phones can tell them.</p>
        <button disabled={working} onClick={press}>{working ? "Paying. This takes about a minute…" : "Pay the workers now"}</button>
        <p>If nobody presses this, our check tomorrow morning decides, with a new forecast.</p>
        {problem && <p role="alert">{problem}</p>}
      </div>
    </section>
  );
}
