import Link from "next/link";
import styles from "./brand.module.css";

/** Our logo: a home in front of a low sun, with its door open. */
export function Logo() {
  return (
    <svg className={styles.logo} viewBox="0 0 42 36" aria-hidden="true">
      <circle cx="28" cy="14" r="14" fill="#cf3d0e" />
      <path d="M16 7 32 21.2 28.6 25 27 23.6V36H5V23.6L3.4 25 0 21.2Z" fill="currentColor" />
      <path d="M11 36.5v-10a5 5 0 0 1 10 0v10Z" fill="#ffc21a" />
    </svg>
  );
}

export function Brand({ link = true }: { link?: boolean }) {
  const name = <><Logo />HeatPay</>;
  return link ? <Link className={styles.brand} href="/">{name}</Link> : <span className={styles.brand}>{name}</span>;
}
