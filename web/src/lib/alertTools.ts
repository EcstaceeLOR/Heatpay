import { del, get, list, put } from "@vercel/blob";
import { sendNotification, WebPushError } from "web-push";
import type { AlertStore, AlertTools, SignUp } from "./alerts.ts";
import { requireEnv } from "./env.ts";
import { readFund, readWorker } from "./readFund.ts";

/** Push services want to know who is sending. */
const SITE = "https://heatpay-one.vercel.app";

/** Private files in our own Vercel project. They hold no names and no phone numbers. */
const store: AlertStore = {
  async list() {
    const paths: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: "alerts/", cursor });
      paths.push(...page.blobs.map(({ pathname }) => pathname));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return paths;
  },
  async read(path) {
    const file = await get(path, { access: "private", useCache: false });
    return file?.stream ? ((await new Response(file.stream).json()) as SignUp) : null;
  },
  async save(path, signUp) {
    await put(path, JSON.stringify(signUp), { access: "private", allowOverwrite: true, contentType: "application/json", cacheControlMaxAge: 60 });
  },
  remove: (paths) => del(paths),
};

const push: AlertTools["push"] = async (subscription, message, secondsToLive) => {
  const vapidDetails = { subject: SITE, publicKey: requireEnv("ALERTS_PUBLIC_KEY"), privateKey: requireEnv("ALERTS_PRIVATE_KEY") };
  try {
    await sendNotification(subscription, JSON.stringify(message), { vapidDetails, TTL: secondsToLive, urgency: "high", timeout: 15_000 });
    return "sent";
  } catch (error) {
    // The phone's owner turned alerts off, or the address never existed. Any other refusal may be our own fault.
    if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) return "gone";
    throw error;
  }
};

export const alertTools: AlertTools = { store, push, readFund, readWorker };
