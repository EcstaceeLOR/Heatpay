import styles from "@/app/message.module.css";

export default function WorkerNotFound() {
  return (
    <main className={styles.page}>
      <h1>This link does not work</h1>
      <p>Please open the link you were sent again, or ask the organisation that signed you up.</p>
    </main>
  );
}
