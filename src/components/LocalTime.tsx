"use client";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** Renders an ISO time in the viewer's timezone. The server snapshot is empty, so server (UTC) and browser never disagree. */
export function LocalTime({ iso, withDate = true }: { iso: string; withDate?: boolean }) {
  const text = useSyncExternalStore(
    subscribe,
    () => { const d = new Date(iso); return withDate ? d.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); },
    () => "",
  );
  return <time dateTime={iso} suppressHydrationWarning>{text}</time>;
}
