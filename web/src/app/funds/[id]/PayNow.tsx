"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "./fund.module.css";

/** For a fund whose rule is met now, so nobody has to wait for our morning check. */
export function PayNow({ fundId, started }: { fundId: number; started: boolean }) {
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
      <h2>{started ? "The workers are being paid" : "The workers can be paid now"}</h2>
      <div>
        <p>{started
          ? "The money is unlocked and set aside for them. This usually takes about a minute, and this page updates by itself."
          : "Anyone can ask for this, and the contract checks the rule. Make sure your workers have opened their links first, so their phones can tell them."}</p>
        <button disabled={working} onClick={press}>{working ? "Paying. This takes about a minute…" : started ? "Carry on paying" : "Pay the workers now"}</button>
        <p>{started ? "Press this only if nothing changes for a few minutes. Nobody can be paid twice." : "If nobody presses this, our check tomorrow morning decides, with a new forecast."}</p>
        {problem && <p role="alert">{problem}</p>}
      </div>
    </section>
  );
}
