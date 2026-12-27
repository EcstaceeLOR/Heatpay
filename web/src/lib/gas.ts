/** Network fees on the test network: 0.00000001 test TAO for each unit of gas. */
export const GAS_PRICE = 10_000_000_000n;

/** The most gas needed to open a fund, measured on a copy of the network and rounded up. */
export function gasToOpenFund(workers: number, days: number): bigint {
  return 900_000n + 26_000n * BigInt(workers) + 2_500n * BigInt(days);
}

/** Allow `max` goes for each key in any `window` milliseconds. */
export function rateLimit(max: number, window: number): (key: string) => boolean {
  const goes = new Map<string, number[]>();
  return (key) => {
    const now = Date.now();
    for (const [other, times] of goes) {
      if (times.every((time) => now - time >= window)) goes.delete(other);
    }
    const recent = (goes.get(key) ?? []).filter((time) => now - time < window);
    if (recent.length >= max) return false;
    goes.set(key, [...recent, now]);
    return true;
  };
}
