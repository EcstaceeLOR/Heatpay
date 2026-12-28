import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./home.module.css";

export function Top({ children }: { children?: ReactNode }) {
  return (
    <header className={styles.top}>
      <span className={styles.brand}>HeatPay</span>
      {children && <div className={styles.towns} role="group" aria-label="Town">{children}</div>}
      <Link className={styles.start} href="/start">Start a new fund</Link>
    </header>
  );
}
