"use client";

import { LazyMotion, MotionConfig } from "motion/react";
import { useEffect } from "react";
import { ehTransicaoAbortada } from "@/lib/transicao-abortada";
import { ToastProvider } from "./Toast";

const carregarRecursos = () => import("@/lib/recursos-motion").then((r) => r.default);

/**
 * Um unico ouvinte delegado posiciona o reflexo dos vidros interativos
 * (--gx/--gy) sob o ponteiro. Um quadro por movimento, sem estado React.
 */
function useReflexoDoVidro() {
  useEffect(() => {
    if (!window.matchMedia("(hover: hover)").matches) return;
    let quadro = 0;
    let ultimo: PointerEvent | null = null;
    const aplicar = () => {
      quadro = 0;
      const e = ultimo;
      if (!e || !(e.target instanceof Element)) return;
      const alvo = e.target.closest<HTMLElement>(".glass-interativo");
      if (!alvo) return;
      const r = alvo.getBoundingClientRect();
      alvo.style.setProperty("--gx", `${e.clientX - r.left}px`);
      alvo.style.setProperty("--gy", `${e.clientY - r.top}px`);
    };
    const mover = (e: PointerEvent) => {
      ultimo = e;
      if (!quadro) quadro = requestAnimationFrame(aplicar);
    };
    document.addEventListener("pointermove", mover, { passive: true });
    return () => {
      document.removeEventListener("pointermove", mover);
      cancelAnimationFrame(quadro);
    };
  }, []);
}

/**
 * View Transition cancelada pelo navegador (tela mudou de tamanho no meio da troca de
 * aba): nao e erro do app; impede que vire excecao global no console.
 */
function useSilenciarTransicaoAbortada() {
  useEffect(() => {
    const aoErro = (e: ErrorEvent) => {
      if (ehTransicaoAbortada(e.error)) e.preventDefault();
    };
    const aoRejeitar = (e: PromiseRejectionEvent) => {
      if (ehTransicaoAbortada(e.reason)) e.preventDefault();
    };
    window.addEventListener("error", aoErro);
    window.addEventListener("unhandledrejection", aoRejeitar);
    return () => {
      window.removeEventListener("error", aoErro);
      window.removeEventListener("unhandledrejection", aoRejeitar);
    };
  }, []);
}

/**
 * LazyMotion: os recursos de animacao chegam depois da hidratacao, para nao pesar
 * no carregamento. Com prefers-reduced-motion, o Motion desliga transform e layout.
 */
export function Provedores({ children }: { children: React.ReactNode }) {
  useReflexoDoVidro();
  useSilenciarTransicaoAbortada();
  return (
    <LazyMotion features={carregarRecursos} strict>
      <MotionConfig reducedMotion="user">
        <ToastProvider>{children}</ToastProvider>
      </MotionConfig>
    </LazyMotion>
  );
}
