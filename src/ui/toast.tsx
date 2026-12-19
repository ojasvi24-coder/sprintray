"use client";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, XCircle } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useState } from "react";

type Kind = "success" | "error" | "info";
interface Toast { id: number; kind: Kind; text: string }
const Ctx = createContext<(kind: Kind, text: string) => void>(() => {});
export const useToast = () => useContext(Ctx);

/** Every toast clears itself after about five seconds and can be closed sooner. */
export const TOAST_MS = 5000;
const ICON = { success: CheckCircle2, error: XCircle, info: Info };
const TINT = { success: "text-done", error: "text-danger", info: "text-progress" };

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((kind: Kind, text: string) => {
    const id = Date.now() + Math.random();
    setItems((t) => [...t.slice(-3), { id, kind, text }]);
    setTimeout(() => setItems((t) => t.filter((x) => x.id !== id)), TOAST_MS);
  }, []);
  const value = useMemo(() => push, [push]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <div aria-live="polite" className="fixed bottom-4 right-4 z-[60] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2">
        <AnimatePresence initial={false}>
          {items.map((t) => {
            const Icon = ICON[t.kind];
            return (
              <motion.div key={t.id} layout initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.2 }}
                className="glass flex items-start gap-3 rounded-md border border-line p-3 text-sm shadow-pop">
                <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${TINT[t.kind]}`} />
                <p className="flex-1">{t.text}</p>
                <button className="text-muted hover:text-fg min-h-6 min-w-6" aria-label="Dismiss" onClick={() => setItems((x) => x.filter((i) => i.id !== t.id))}>×</button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
