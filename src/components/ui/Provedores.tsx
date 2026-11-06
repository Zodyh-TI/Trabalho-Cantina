"use client";

import { MotionConfig } from "motion/react";
import { ToastProvider } from "./Toast";

/** Com prefers-reduced-motion, o Motion desliga transform e layout e mantem opacidade. */
export function Provedores({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>{children}</ToastProvider>
    </MotionConfig>
  );
}
