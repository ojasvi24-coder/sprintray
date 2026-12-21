"use client";
import { useEffect, useState } from "react";

/** A one-time burst of confetti. Skipped for people who ask for less motion, and it never blocks a click. */
export function Confetti({ onceKey }: { onceKey?: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (onceKey) { if (sessionStorage.getItem(onceKey)) return; sessionStorage.setItem(onceKey, "1"); }
    const on = setTimeout(() => setShow(true), 0);
    const off = setTimeout(() => setShow(false), 1500);
    return () => { clearTimeout(on); clearTimeout(off); };
  }, [onceKey]);
  if (!show) return null;
  return <div aria-hidden className="cheer fixed inset-0 z-30">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ "--i": i } as React.CSSProperties} />)}</div>;
}
