"use client";

import { useRouter } from "next/navigation";
import { startTransition } from "react";
import styles from "../../message.module.css";

export default function FundError({ reset }: { reset: () => void }) {
  const router = useRouter();
  const retry = () => startTransition(() => { router.refresh(); reset(); });
  return (
    <main className={styles.page}>
      <h1>We could not reach the network</h1>
      <p>The fund and its money are not affected. Only this page failed to load.</p>
      <button className={styles.button} onClick={retry}>Try again</button>
    </main>
  );
}
