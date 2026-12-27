"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import styles from "./worker.module.css";

type Props = { text: string; locale: string; listen: string; stop: string };

const findVoice = (locale: string) => {
  const voices = window.speechSynthesis?.getVoices() ?? [];
  return voices.find(({ lang }) => lang.replace("_", "-") === locale) ?? voices.find(({ lang }) => lang.slice(0, 2) === locale.slice(0, 2));
};
const onVoices = (changed: () => void) => {
  window.speechSynthesis?.addEventListener?.("voiceschanged", changed);
  return () => window.speechSynthesis?.removeEventListener?.("voiceschanged", changed);
};

/** Read the message aloud with the phone's own voice. Shows nothing if the phone has none for the language. */
export function Listen({ text, locale, listen, stop }: Props) {
  const canSpeak = useSyncExternalStore(onVoices, () => findVoice(locale) !== undefined, () => false);
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  if (!canSpeak) return null;

  const press = () => {
    window.speechSynthesis.cancel();
    if (speaking) return setSpeaking(false);
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = locale;
    speech.voice = findVoice(locale) ?? null;
    speech.rate = 0.9;
    speech.onend = speech.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(speech);
    setSpeaking(true);
  };
  return <button className={styles.listen} onClick={press}>{speaking ? stop : listen}</button>;
}
