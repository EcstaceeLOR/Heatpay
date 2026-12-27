/** Network fees on the test network: 0.00000001 test TAO for each unit of gas. */
export const GAS_PRICE = 10_000_000_000n;

/**
 * Enough gas to open a fund. Measured on a copy of the network with 1 to 100 workers and 30 to 360
 * days, plus at least 12%. Leave out workers or days that are already on the network.
 */
export function gasToOpenFund(workers: number, days: number): bigint {
  return 450_000n + 26_000n * BigInt(workers) + 2_500n * BigInt(days);
}

/** Enough gas to take back a fund's unused money, about twice what it uses. */
export const GAS_TO_REFUND = 120_000n;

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
