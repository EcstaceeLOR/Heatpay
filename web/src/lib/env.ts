/** Read a required setting, failing with its name (never its value) when it is missing. */
export function requireEnv(name: string, source: Record<string, string | undefined> = process.env): string {
  const value = source[name]?.trim();
  if (!value) throw new Error(`Missing setting ${name}. Copy .env.example to web/.env.local and fill it in.`);
  return value;
}
