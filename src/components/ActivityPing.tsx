"use client";
import { useEffect } from "react";

/**
 * Keeps the idle timeout honest for someone who works in one open tab. Real activity (a click or a key) at most every few minutes
 * asks the auth route for the session, which renews the cookie. Background requests never renew it, so a late reply cannot
 * overwrite the cookie a sign-in or role switch just set.
 */
export function ActivityPing({ everyMs = 4 * 60_000 }: { everyMs?: number }) {
  useEffect(() => {
    let last = Date.now();
    const on = () => {
      if (Date.now() - last < everyMs) return;
      last = Date.now();
      void fetch("/api/auth/session", { cache: "no-store" }).catch(() => undefined);
    };
    window.addEventListener("pointerdown", on, { passive: true });
    window.addEventListener("keydown", on);
    return () => { window.removeEventListener("pointerdown", on); window.removeEventListener("keydown", on); };
  }, [everyMs]);
  return null;
}
