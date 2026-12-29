"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { readFundsOf } from "@/lib/browserChain";
import { explainError } from "@/lib/explainError";
import { readAddresses, setWallets } from "@/lib/knownWallets";
import type { MyFund } from "@/lib/myFunds";
import { askAddresses, shortAddress } from "@/lib/ownWallet";
import { getPastFunds, getSavedFund, NO_FUNDS, onSavedFund, testWallet } from "@/lib/savedFund";
import { WalletPicker } from "./WalletPicker";
import styles from "./myFunds.module.css";

type Props = {
  /** Addresses joined by commas. */
  wallets: string;
  /** False when nobody asked: then it only shows if this browser's test wallet has a fund. */
  asked: boolean;
};

export function FundList({ wallets, asked }: Props) {
  const test = useSyncExternalStore(onSavedFund, testWallet, () => null);
  const saved = useSyncExternalStore(onSavedFund, getSavedFund, () => null);
  const past = useSyncExternalStore(onSavedFund, getPastFunds, () => NO_FUNDS);
  const connected = useMemo(() => readAddresses(wallets), [wallets]);
  const [changing, setChanging] = useState(false);
  const [tries, setTries] = useState(0);
  const [answer, setAnswer] = useState<{ to: string; funds: MyFund[]; problem: string } | null>(null);

  // Ask again after another wallet, another fund, or a failure.
  const question = `${wallets} ${test} ${saved?.locked && saved.fundId} ${tries}`;
  useEffect(() => {
    const owners = test ? [...connected, test] : connected;
    if (owners.length === 0) return;
    let current = true;
    readFundsOf(owners).then(
      (funds) => current && setAnswer({ to: question, funds, problem: "" }),
      (error) => {
        console.warn(error);
        if (current) setAnswer({ to: question, funds: [], problem: explainError(error) });
      },
    );
    return () => { current = false; };
  }, [connected, test, question]);

  const { funds, problem } = answer?.to === question ? answer : { funds: null, problem: "" };
  if (!asked && !funds?.length) return null;
  const hasLinks = (id: number) => id in past || (saved?.locked === true && saved.fundId === id);
  const picking = connected.length === 0 || changing;
  return (
    <section className={styles.band} aria-label="Your funds">
      {(connected.length > 0 || Boolean(funds?.length)) && (
        <div className={styles.head}>
          <h2>Your funds</h2>
          {connected.length > 0 && (
            <p>
              <span>{connected.map(shortAddress).join(", ")}</span>
              <button onClick={() => setChanging(!changing)}>{changing ? "Keep this wallet" : "Use another wallet"}</button>
              <button onClick={() => { setWallets([]); setChanging(false); }}>Disconnect</button>
            </p>
          )}
        </div>
      )}
      {(connected.length > 0 || test) && !funds && !problem && <p role="status">Looking for your funds on the network…</p>}
      {problem && <p role="alert">{problem} <button onClick={() => setTries(tries + 1)}>Try again</button></p>}
      {funds && funds.length > 0 && (
        <>
          <ul className={styles.funds}>
            {funds.map(({ id, town, state, text, organisation }) => (
              <li key={id} data-state={state}>
                <h3>{town}<span>Fund {id}</span></h3>
                <p>{text}</p>
                {organisation.toLowerCase() === test?.toLowerCase() && <p>Opened with the test wallet in this browser.</p>}
                <p className={styles.go}>
                  <Link href={`/funds/${id}`}>{state === "over" ? "Take back the money" : "See this fund"}</Link>
                  {hasLinks(id) && <Link href={`/start?fund=${id}`}>Workers&apos; links</Link>}
                </p>
              </li>
            ))}
          </ul>
          <p>Unused money stays locked until a fund&apos;s last day. After that, open the fund to take it back.</p>
        </>
      )}
      {funds?.length === 0 && connected.length > 0 && !changing && <p>This wallet has not opened a fund yet. If you used a different one, choose “Use another wallet”.</p>}
      {asked && picking && (
        <div className={styles.pick}>
          <p>Connect the wallet you opened your funds with. We only read its address, which is public. Nothing is sent.</p>
          <WalletPicker connect={async (wallet) => { setWallets(await askAddresses(wallet, changing)); setChanging(false); }} />
        </div>
      )}
    </section>
  );
}
