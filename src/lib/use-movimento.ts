"use client";

import { useReducedMotion, type Transition } from "motion/react";
import { DUR_REDUZIDO } from "./motion";

/**
 * Ajusta uma transicao ao prefers-reduced-motion: sem atraso, sem mola e com no
 * maximo 150ms. Deslocamentos e escalas ja sao desligados pelo MotionConfig.
 */
export function useMovimento() {
  const reduzido = useReducedMotion();
  return (transicao: Transition & { duration?: number }): Transition =>
    reduzido
      ? { duration: Math.min(transicao.duration ?? DUR_REDUZIDO, DUR_REDUZIDO), ease: "linear" }
      : transicao;
}
