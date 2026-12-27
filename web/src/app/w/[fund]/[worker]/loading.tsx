import { Scene } from "./Scene";
import styles from "./worker.module.css";

export default function LoadingWorker() {
  return (
    <main className={styles.page} aria-busy="true">
      <Scene />
      <div className={styles.body}><h1>One moment…</h1></div>
    </main>
  );
}
