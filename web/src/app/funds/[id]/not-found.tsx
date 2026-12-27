import Link from "next/link";
import styles from "../../message.module.css";

export default function FundNotFound() {
  return (
    <main className={styles.page}>
      <h1>There is no fund with this number</h1>
      <p>Check the link you were given.</p>
      <Link className={styles.button} href="/">Go to the start</Link>
    </main>
  );
}
