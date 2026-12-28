"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import type { Address } from "viem";
import { Invite } from "@/app/start/Invite";
import { readSendLink } from "@/lib/sendList";

const onHash = (changed: () => void) => {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
};

/** The organisation's list, opened on its phone. It comes from the part of the link that no server sees. */
export function SendFromPhone() {
  const hash = useSyncExternalStore(onHash, () => location.hash, () => null);
  const list = useMemo(() => (hash === null ? null : readSendLink(hash)), [hash]);
  const [invited, setInvited] = useState<Address[]>([]);
  if (hash === null) return <h1>One moment…</h1>;
  if (!list) {
    return (
      <>
        <h1>This link is not complete</h1>
        <p>Open your locked fund on the computer you made it with, then scan the code there again.</p>
      </>
    );
  }
  return (
    <>
      <h1>Send each worker their link</h1>
      <p>Each button opens WhatsApp with the message written. Press send there, then come back for the next person.</p>
      <Invite {...list} invited={invited} onSent={(address) => setInvited((before) => (before.includes(address) ? before : [...before, address]))} />
    </>
  );
}
