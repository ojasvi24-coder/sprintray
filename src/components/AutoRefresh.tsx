"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Re-reads the page when the tab comes back into view and every few seconds while it is visible, so a checklist updates by itself. */
export function AutoRefresh({ everyMs = 6000 }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const go = () => { if (document.visibilityState === "visible") router.refresh(); };
    const t = setInterval(go, everyMs);
    document.addEventListener("visibilitychange", go);
    window.addEventListener("focus", go);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", go); window.removeEventListener("focus", go); };
  }, [router, everyMs]);
  return null;
}
