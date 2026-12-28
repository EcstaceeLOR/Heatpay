import { Brand } from "@/app/Brand";
import styles from "./fund.module.css";

export default function LoadingFund() {
  return (
    <main className={styles.page} aria-busy="true">
      <header className={styles.top}><Brand link={false} /></header>
      <div className={styles.head}><h1>Reading the fund from the network</h1></div>
      <div className={styles.week}>
        <div className={styles.today}>Today</div>
        <div className={styles.emptyWeek}>This can take a few seconds.</div>
      </div>
    </main>
  );
}
