"use client";

import { useEffect, useState } from "react";
import type { Language } from "@/lib/message";
import type { AlertText } from "@/lib/workerText";
import styles from "./worker.module.css";

type Props = { fund: number; worker: string; publicKey: string; language: Language; text: AlertText };
type Status = "checking" | "off" | "working" | "on" | "failed" | "blocked" | "iphone" | "unsupported";

/** Our service worker only looks after the workers' pages. */
const SCOPE = "/w/";

/** Lets a worker's phone show an alert when they are paid, even with this page closed. */
export function Alerts({ fund, worker, publicKey, language, text }: Props) {
  const [status, setStatus] = useState<Status>("checking");
  const key = `heatpay:alerts:${fund}:${worker.toLowerCase()}`;
  useEffect(() => {
    let current = true;
    statusNow(key).then((now) => {
      if (current) setStatus(now);
      // Alerts follow the language the worker now reads. If this fails, it is tried when the page next opens.
      if (now === "on" && localStorage.getItem(key) !== language) signUp({ key, fund, worker, publicKey, language }).catch(console.warn);
    }, () => current && setStatus("unsupported"));
    return () => { current = false; };
  }, [key, fund, worker, publicKey, language]);

  const turnOn = async () => {
    setStatus("working");
    try {
      const answer = await Notification.requestPermission();
      if (answer !== "granted") return setStatus(answer === "denied" ? "blocked" : "off");
      await signUp({ key, fund, worker, publicKey, language });
      setStatus("on");
    } catch (error) {
      console.warn(error);
      setStatus("failed");
    }
  };

  const turnOff = async () => {
    setStatus("working");
    try {
      // The phone keeps its subscription, because it may be signed up on another worker's page too.
      const subscription = await subscribe(publicKey);
      await ask("DELETE", { fund, worker, endpoint: subscription.endpoint });
      localStorage.removeItem(key);
      setStatus("off");
    } catch (error) {
      console.warn(error);
      setStatus("failed");
    }
  };

  if (status === "blocked" || status === "iphone" || status === "unsupported") return <p className={styles.alertNote}>{text[status]}</p>;
  if (status === "on") {
    return (
      <div className={styles.alertNote} role="status">
        <p>{text.on}</p>
        <button onClick={turnOff}>{text.off}</button>
      </div>
    );
  }
  return (
    <>
      <button className={styles.alert} disabled={status === "working" || status === "checking"} onClick={turnOn}>{status === "working" ? text.working : text.button}</button>
      {status === "failed" && <p role="alert">{text.failed}</p>}
    </>
  );
}

async function signUp({ key, fund, worker, publicKey, language }: Omit<Props, "text"> & { key: string }) {
  const subscription = await subscribe(publicKey);
  await ask("POST", { fund, worker, language, subscription: subscription.toJSON() });
  localStorage.setItem(key, language);
}

async function statusNow(key: string): Promise<Status> {
  if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) {
    // An iPhone only allows alerts for pages on its home screen. iPads say they are Macs.
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    return apple ? "iphone" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted" || localStorage.getItem(key) === null) return "off";
  const registration = await navigator.serviceWorker.getRegistration(SCOPE);
  return (await registration?.pushManager.getSubscription()) ? "on" : "off";
}

async function subscribe(publicKey: string): Promise<PushSubscription> {
  await navigator.serviceWorker.register("/sw.js", { scope: SCOPE });
  const { pushManager } = await navigator.serviceWorker.ready;
  const applicationServerKey = Uint8Array.from(atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")), (letter) => letter.charCodeAt(0));
  const known = await pushManager.getSubscription();
  const old = known?.options.applicationServerKey;
  if (known && old && new Uint8Array(old).join() !== applicationServerKey.join()) await known.unsubscribe();
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
}

async function ask(method: "POST" | "DELETE", body: object) {
  const response = await fetch("/api/alerts", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`The alerts service answered ${response.status}.`);
}
