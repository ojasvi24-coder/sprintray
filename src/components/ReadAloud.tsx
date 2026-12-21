"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Volume2, Square } from "lucide-react";
import { btnSecondary } from "./ui";

/** Reads text with the browser's own speech engine. Hidden when the browser has none. Only runs on a click. */
export function ReadAloud({ text }: { text: string }) {
  const ok = useSyncExternalStore(() => () => {}, () => "speechSynthesis" in window, () => false);
  const [on, setOn] = useState(false);
  useEffect(() => () => { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); }, []);
  if (!ok) return null;
  const toggle = () => {
    const s = window.speechSynthesis;
    if (on) { s.cancel(); setOn(false); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.onend = () => setOn(false); u.onerror = () => setOn(false);
    s.cancel(); s.speak(u); setOn(true);
  };
  return <button type="button" onClick={toggle} className={btnSecondary} aria-pressed={on}>{on ? <Square aria-hidden className="size-4" /> : <Volume2 aria-hidden className="size-4" />}{on ? "Stop" : "Read aloud"}</button>;
}
