import type { Metadata } from "next";
import { Brand } from "@/app/Brand";
import { SendFromPhone } from "./SendFromPhone";
import styles from "./send.module.css";

export const metadata: Metadata = { title: "Send the links", robots: { index: false } };

export default function SendPage() {
  return (
    <main className={styles.page}>
      <header><Brand /></header>
      <SendFromPhone />
    </main>
  );
}
