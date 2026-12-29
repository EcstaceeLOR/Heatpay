"use client";

import dynamic from "next/dynamic";
import { useState, useSyncExternalStore } from "react";
import { hasTestWallet, knownWallets, onKnownWallets } from "@/lib/knownWallets";
import styles from "./myFunds.module.css";

/** Only people with a fund, or who ask, download the part that reads the network. */
const FundList = dynamic(() => import("./FundList").then((file) => file.FundList), { ssr: false });

/** For the header: a button to connect a wallet, and under it the funds that wallet opened. */
export function MyFunds() {
  const wallets = useSyncExternalStore(onKnownWallets, knownWallets, () => "");
  const testWallet = useSyncExternalStore(onKnownWallets, hasTestWallet, () => false);
  /** What the person chose. Until then, it is open for anyone who has connected before. */
  const [choice, setChoice] = useState<boolean | null>(null);
  const open = choice ?? wallets !== "";
  return (
    <>
      <button className={styles.connect} aria-expanded={open} onClick={() => setChoice(!open)}>{wallets ? "Your funds" : "Connect wallet"}</button>
      {(open || (choice === null && testWallet)) && <FundList wallets={wallets} asked={open} />}
    </>
  );
}
