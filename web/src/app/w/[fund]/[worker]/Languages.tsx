"use client";

import type { Language } from "@/lib/message";
import styles from "./worker.module.css";

type Props = { languages: { id: Language; name: string }[]; current: Language; cookie: string };

function remember(cookie: string, language: Language) {
  document.cookie = `${cookie}=${language}; path=/w; max-age=31536000; samesite=lax`;
}

/** Each language by its own name. The choice is kept on this phone, for the next time the link is opened. */
export function Languages({ languages, current, cookie }: Props) {
  return (
    <nav className={styles.languages} aria-label="Language">
      {languages.map(({ id, name }) => (
        <a key={id} href={`?lang=${id}`} lang={id} aria-current={id === current || undefined} onClick={() => remember(cookie, id)}>{name}</a>
      ))}
    </nav>
  );
}
