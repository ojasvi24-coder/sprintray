"use client";
import { useState, useTransition } from "react";
import type { ActionResult } from "@/server/action";

export function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<ActionResult>) => start(async () => {
    setError(null);
    const r = await fn();
    if (!r.ok) setError(r.error);
  });
  return { pending, error, run };
}
