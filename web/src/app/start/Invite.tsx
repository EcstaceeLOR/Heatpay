"use client";

import { encode } from "uqr";
import type { Address } from "viem";
import { WORKERS_PER_CODE, type SendList } from "@/lib/sendList";
import { invitation, whatsappLink, whatsappNumber } from "@/lib/whatsapp";
import { workerLink, type Worker } from "@/lib/workerList";
import styles from "./invite.module.css";

type Props = SendList & {
  /** Wallets of the workers whose message has been opened. */
  invited: readonly Address[];
  onSent: (address: Address) => void;
};

/** One tap for each worker. The message opens in the organisation's own WhatsApp, so we never see the number. */
export function Invite({ fundId, city, dollars, workers, invited, onSent }: Props) {
  const send = ({ name, phone, address }: Worker) => {
    const text = invitation({ name, city, dollars, link: workerLink(location.origin, fundId, address) });
    window.open(whatsappLink(whatsappNumber(phone, city), text), "_blank", "noopener,noreferrer");
    onSent(address);
  };
  return (
    <ul className={styles.list}>
      {workers.map((worker) => {
        const number = whatsappNumber(worker.phone, city);
        const done = invited.includes(worker.address);
        return (
          <li key={worker.address}>
            <span><strong>{worker.name}</strong><br />{number ? `+${number}` : "No number. WhatsApp will ask who to send it to."}</span>
            <button data-done={done} onClick={() => send(worker)}>{done ? "Send again" : "Send on WhatsApp"}</button>
          </li>
        );
      })}
    </ul>
  );
}

/** For an organisation whose WhatsApp is on its phone: a code that opens the same list there. */
export function PhoneCodes({ links, workers }: { links: string[]; workers: number }) {
  return (
    <div className={styles.phone}>
      <h3>WhatsApp only on your phone?</h3>
      <p>Point your phone&apos;s camera at {links.length > 1 ? "each code" : "this code"} and open the link. The same list opens there, and its buttons use the WhatsApp on your phone. You do not need to connect it to this computer.</p>
      <div className={styles.codes}>
        {links.map((link, i) => (
          <figure key={link}>
            <Code text={link} />
            {links.length > 1 && <figcaption>Workers {i * WORKERS_PER_CODE + 1} to {Math.min((i + 1) * WORKERS_PER_CODE, workers)}</figcaption>}
          </figure>
        ))}
      </div>
      <p className={styles.small}>The names and numbers are inside the code itself. We do not receive them. Anyone who scans it can see them, so do not share a picture of it.</p>
    </div>
  );
}

function Code({ text }: { text: string }) {
  const { data, size } = encode(text, { ecc: "L", border: 3 });
  const squares = data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return (
    <svg className={styles.code} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label="Code to scan with your phone">
      <path fill="#fff" d={`M0 0h${size}v${size}H0z`} />
      <path fill="#000" d={squares} />
    </svg>
  );
}
