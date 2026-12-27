/**
 * Print sample worker messages, for a speaker of the language to check. Sends nothing to anyone.
 *
 *   npm run message -- fr      the fixed message and five by the AI
 *   npm run message -- en 10   more of them
 */
import { dayNumber } from "../src/lib/days.ts";
import { requireEnv } from "../src/lib/env.ts";
import { draftMessage, fixedMessage, writeMessage } from "../src/lib/message.ts";

const [language = "", count = "5"] = process.argv.slice(2);
if (language !== "en" && language !== "fr") throw new Error("Choose a language: en or fr");

const firstDay = dayNumber(new Date("2026-12-30"));
/** @type {import("../src/lib/message.ts").MessageFacts} */
const facts = { city: "tunis", firstDay, lastDay: firstDay + 2, amount: 10_000_000n };
const chutesKey = requireEnv("CHUTES_API_KEY");

console.log(`Fixed message:\n  ${fixedMessage(language, facts)}\n\nBy the AI:`);
const drafts = await Promise.allSettled(Array.from({ length: Number(count) }, () => draftMessage(language, { chutesKey })));
for (const draft of drafts) {
  if (draft.status === "rejected") console.log(`  (${draft.reason.message} The fixed message is used instead.)`);
  else console.log(`  ${draft.value}`);
}
const { text, writtenBy } = await writeMessage(language, facts, { chutesKey });
console.log(`\nFilled in, by the ${writtenBy}:\n  ${text}`);
