const CHAT_URL = "https://llm.chutes.ai/v1/chat/completions";
const MODEL = "google/gemma-4-31B-turbo-TEE";

export type ChatMessage = { role: "system" | "user"; content: string };
type Options = { key: string; maxTokens: number; temperature?: number; timeoutMs?: number; fetch?: typeof fetch };

/** Ask the AI model on Chutes and return its words. They are never trusted: check them before use. */
export async function askChutes(messages: ChatMessage[], { key, maxTokens, temperature = 0, timeoutMs = 60_000, fetch: get = fetch }: Options): Promise<string> {
  const response = await get(CHAT_URL, {
    method: "POST",
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: MODEL, temperature, max_tokens: maxTokens, messages }),
  });
  if (!response.ok) throw new Error(`Chutes answered ${response.status}.`);
  const reply = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
  const content = reply.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw new Error("Chutes sent a reply we could not read.");
  return content.trim();
}
