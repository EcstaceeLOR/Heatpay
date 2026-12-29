"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore, type ChangeEvent } from "react";
import type { Address, Hex } from "viem";
import { WalletPicker } from "@/app/WalletPicker";
import { connectOrganisation, connectWallet } from "@/lib/browserChain";
import { explainError } from "@/lib/explainError";
import { addWallet } from "@/lib/knownWallets";
import { takeBack } from "@/lib/openFund";
import { connectOwnWallet, shortAddress, type OwnWallet } from "@/lib/ownWallet";
import { findKey, keyOpens, knownKey, onSavedFund } from "@/lib/savedFund";
import styles from "./fund.module.css";

type Props = { fundId: number; organisation: Address; left: string };

/** For the organisation, once its fund has ended. Its key is used here in the browser and sent nowhere. */
export function TakeBack({ fundId, organisation, left }: Props) {
  const router = useRouter();
  const saved = useSyncExternalStore(onSavedFund, knownKey, () => null);
  const [opened, setOpened] = useState<Hex | null>(null);
  const [own, setOwn] = useState<OwnWallet | null>(null);
  const [asking, setAsking] = useState(false);
  const [state, setState] = useState<"idle" | "working" | "done">("idle");
  /** What was in the fund when the button was pressed. */
  const [asked, setAsked] = useState("");
  const [problem, setProblem] = useState("");
  const mine = useMemo(() => saved !== null && keyOpens(saved, organisation), [saved, organisation]);
  const key = mine ? saved : opened;

  const openFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const found = file.size < 10_000 ? findKey(await file.text()) : null;
    const fits = found !== null && keyOpens(found, organisation);
    setOpened(fits ? found : null);
    setProblem(fits ? "" : found ? "That key is for a different organisation's fund." : "There is no key in that file.");
  };
  const connected = (wallet: OwnWallet) => {
    const fits = wallet.address.toLowerCase() === organisation.toLowerCase();
    setOwn(fits ? wallet : null);
    if (fits) addWallet(wallet.address);
    setProblem(fits ? "" : `This fund was opened by the wallet ${shortAddress(organisation)}. Choose that one in your wallet app, then connect again.`);
  };
  const press = async () => {
    if (!key && !own) return;
    setState("working");
    setAsked(left);
    setProblem("");
    try {
      await takeBack(fundId, own ? connectWallet(own, setAsking) : connectOrganisation(key!));
      setState("done");
    } catch (error) {
      console.warn(error);
      setProblem(explainError(error));
      setState("idle");
    }
    router.refresh();
  };

  // An empty fund also means it worked, even if the network's answer never reached this browser.
  if (state === "done" || (asked && left === "0")) {
    return (
      <section className={styles.takeBack} role="status">
        <h2>{asked} test dollars are back with you</h2>
        <p>They are in the wallet that opened this fund.{mine && " Your next fund from this browser will use them first."}</p>
      </section>
    );
  }
  if (left === "0") return null;
  return (
    <section className={styles.takeBack}>
      <h2>Take back the unused money</h2>
      <div>
        {key || own ? (
          <>
            <p>It goes to the wallet that opened this fund. Money already promised to workers is not touched.</p>
            <button disabled={state === "working"} onClick={press}>{asking ? "Confirm in your wallet…" : state === "working" ? "Working…" : `Take back ${left} test dollars`}</button>
          </>
        ) : (
          <>
            <p>Only the organisation that opened this fund can do this. If you saved a key file, open it. The key stays in this browser.</p>
            <label className={styles.keyFile}>Open the key file<input type="file" accept=".txt,text/plain" onChange={openFile} /></label>
            <p>If you paid from your own wallet, connect it.</p>
            <WalletPicker connect={async (wallet) => connected(await connectOwnWallet(wallet))} />
          </>
        )}
        {problem && <p role="alert">{problem}</p>}
      </div>
    </section>
  );
}
