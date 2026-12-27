/**
 * Run paid work once for everyone who asks for the same thing at the same time. Gives null when it
 * fails, and then leaves it alone for `pause` milliseconds, so a fault cannot spend our credit.
 */
export function shareWork<Query, Result>(name: string, pause: number, work: (query: Query) => Promise<Result>): (query: Query) => Promise<Result | null> {
  const running = new Map<string, Promise<Result | null>>();
  const failedAt = new Map<string, number>();

  return async (query) => {
    const key = JSON.stringify(query);
    if (Date.now() - (failedAt.get(key) ?? -Infinity) < pause) return null;
    const known = running.get(key);
    if (known) return known;
    const attempt = work(query)
      .catch((error: unknown) => {
        failedAt.set(key, Date.now());
        console.error(`${name} failed:`, error instanceof Error ? error.message : error);
        return null;
      })
      .finally(() => running.delete(key));
    running.set(key, attempt);
    return attempt;
  };
}
