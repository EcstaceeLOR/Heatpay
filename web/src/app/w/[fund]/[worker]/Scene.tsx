import styles from "./worker.module.css";

/** A house in the shade of its roof, with the sun coming up behind it. On a wide screen the ground goes on to both sides. */
export function Scene() {
  return (
    <svg className={styles.scene} aria-hidden="true" viewBox="0 0 390 240" preserveAspectRatio="xMidYMax meet">
      <circle cx="272" cy="104" r="80" fill="var(--hot-1)" />
      <path d="M-3000 190 H-800 C-300 130 -60 150 80 142 S200 172 280 168 360 160 400 150 S900 120 1200 190 H3400 V240 H-3000 Z" fill="var(--warm)" />
      <path d="M52 132 L128 80 L204 132 V212 H52 Z" fill="var(--shade)" />
      <path d="M128 80 L204 132 V212 H160 V146 Z" fill="var(--maroon)" opacity=".25" />
      <path d="M36 138 L128 66 L220 138 L210 150 L128 90 L46 150 Z" fill="var(--maroon)" />
      <path d="M108 212 V164 H146 V212 Z" fill="var(--sun)" />
      <path d="M-3000 212 H3400 V240 H-3000 Z" fill="var(--sun)" />
    </svg>
  );
}
