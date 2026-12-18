"use client";
import { motion, useReducedMotion } from "framer-motion";
import { usePathname } from "next/navigation";

/** Fades and lifts the page in on navigation. Skipped for reduced motion. */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const reduce = useReducedMotion();
  return (
    <motion.div key={path} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}>
      {children}
    </motion.div>
  );
}
