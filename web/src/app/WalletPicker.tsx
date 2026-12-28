"use client";

import { useState, useSyncExternalStore } from "react";
import { explainError } from "@/lib/explainError";
import { connectOwnWallet, foundWallets, noWallets, onFoundWallets, type FoundWallet, type OwnWallet } from "@/lib/ownWallet";

/** A button for each wallet app found in this browser. The buttons take their look from the page around them. */
export function WalletPicker({ onConnected }: { onConnected: (wallet: OwnWallet) => void }) {
  const wallets = useSyncExternalStore(onFoundWallets, foundWallets, noWallets);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const connect = async (wallet: FoundWallet) => {
    setBusy(true);
    setProblem("");
    try {
      onConnected(await connectOwnWallet(wallet));
    } catch (error) {
      console.warn(error);
      setProblem(explainError(error));
    }
    setBusy(false);
  };
  if (wallets.length === 0) {
    return <p>We found no wallet app in this browser. On a computer, add one such as MetaMask to your browser, then reload this page. On a phone, open this site inside your wallet app, in its own browser.</p>;
  }
  return (
    <>
      {wallets.map((wallet) => <button key={wallet.id} disabled={busy} onClick={() => connect(wallet)}>{busy ? "Look at your wallet…" : `Connect ${wallet.name}`}</button>)}
      {problem && <p role="alert">{problem}</p>}
    </>
  );
}
