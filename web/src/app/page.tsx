import Link from "next/link";
import styles from "./message.module.css";

export default function Home() {
  return (
    <main className={styles.page}>
      <h1>HeatPay pays outdoor workers before a heatwave arrives</h1>
      <p>So they can afford to stay home. This is a work in progress and uses test money only.</p>
      <Link className={styles.button} href="/start">Start a fund</Link>
      <Link href="/funds/2">See the Beitbridge fund</Link>
      <Link href="/replay">Watch a replay: Tunis, August 2026</Link>
      <Link href="/results">See how often the rule was right</Link>
    </main>
  );
}
