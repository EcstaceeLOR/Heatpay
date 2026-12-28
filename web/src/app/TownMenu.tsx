"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { cityIds, countries, getCity, type CityId } from "@/lib/cities";
import styles from "./townMenu.module.css";

const towns = cityIds.map((id) => ({ id, name: getCity(id).name, country: countries[id] })).sort((a, b) => a.name.localeCompare(b.name));

type Props = {
  current: CityId;
  /** Show the town here, instead of going to its page. */
  onPick?: (id: CityId) => void;
  /** For a menu at the right edge of the page. */
  atRight?: boolean;
};

/** The town's name with a small arrow. It opens a list of every town, each leading to its own chart. */
export function TownMenu({ current, onPick, atRight = false }: Props) {
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => { if (menu.current) menu.current.open = false; };
  useEffect(() => {
    const outside = (event: Event) => { if (!menu.current?.contains(event.target as Node)) close(); };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !menu.current?.open) return;
      close();
      menu.current.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  return (
    <details ref={menu} className={atRight ? `${styles.menu} ${styles.atRight}` : styles.menu}>
      <summary aria-label={`${getCity(current).name}. See another town`}>
        {getCity(current).name}
        <svg viewBox="0 0 16 10" aria-hidden="true"><path d="M2 2l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </summary>
      <ul>
        {towns.map(({ id, name, country }) => {
          const words = <><strong>{name}</strong><span>{country}</span></>;
          return (
            <li key={id}>
              {onPick
                ? <button aria-current={id === current || undefined} onClick={() => { onPick(id); close(); }}>{words}</button>
                : <Link aria-current={id === current || undefined} href={`/towns/${id}`} onClick={close}>{words}</Link>}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
