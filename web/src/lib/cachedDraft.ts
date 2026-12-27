import { unstable_cache } from "next/cache";
import { after } from "next/server";
import { requireEnv } from "./env.ts";
import { draftMessage, type AiLanguage, type Language } from "./message.ts";
import { shareWork } from "./shareWork.ts";

const ONE_DAY = 86_400;
const PAUSE_AFTER_FAILURE = 10 * 60_000;
const PATIENCE = 2_500;

/** Languages in which a speaker has approved samples of the AI's wording. The others use the fixed message. */
const APPROVED: AiLanguage[] = ["en"];

/** A draft holds no facts about anyone, so one a day serves every worker. */
const getDraft = shareWork("Message draft", PAUSE_AFTER_FAILURE, unstable_cache(
  (language: AiLanguage) => draftMessage(language, { chutesKey: requireEnv("CHUTES_API_KEY") }),
  ["message-1"],
  { revalidate: ONE_DAY },
));

/** The AI's wording, or null if it is not ready soon. It carries on, so the next worker gets it. */
export async function quickDraft(language: Language): Promise<string | null> {
  const approved = APPROVED.find((each) => each === language);
  if (!approved) return null;
  const draft = getDraft(approved);
  after(draft);
  return Promise.race([draft, new Promise<null>((done) => setTimeout(done, PATIENCE, null))]);
}
