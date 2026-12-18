"use client";
import { animate, useMotionValue, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";

/** A number that counts up once when it appears. With reduced motion it shows the final value at once. */
export function Counter({ value, format = (n: number) => Math.round(n).toLocaleString("en-US") }: { value: number; format?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const mv = useMotionValue(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) { el.textContent = format(value); return; }
    const stop = mv.on("change", (n) => { el.textContent = format(n); });
    const controls = animate(mv, value, { duration: 0.9, ease: [0.2, 0, 0, 1] });
    return () => { stop(); controls.stop(); };
  }, [value, reduce, mv, format]);
  return <span ref={ref} aria-label={format(value)}>{format(value)}</span>;
}
