"use client";

import { LazyMotion, MotionConfig } from "motion/react";
import { ToastProvider } from "./Toast";

const carregarRecursos = () => import("@/lib/recursos-motion").then((r) => r.default);

/**
 * LazyMotion: os recursos de animacao chegam depois da hidratacao, para nao pesar
 * no carregamento. Com prefers-reduced-motion, o Motion desliga transform e layout.
 */
export function Provedores({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={carregarRecursos} strict>
      <MotionConfig reducedMotion="user">
        <ToastProvider>{children}</ToastProvider>
      </MotionConfig>
    </LazyMotion>
  );
}
