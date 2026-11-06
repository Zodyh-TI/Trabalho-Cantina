"use client";

import { motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { DUR_LOGIN, EASE_OUT, fade } from "@/lib/motion";

/**
 * Foto do refeitorio em tela cheia, escurecida, atras de todos os paineis.
 * No login fica desfocada (24px -> 8px na entrada); no app desfoca um pouco mais.
 */
export function Fundo() {
  const pathname = usePathname();
  const reduzido = useReducedMotion();
  const noLogin = pathname === "/login";
  const blur = noLogin ? 8 : 14;

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#141518]"
    >
      <motion.div
        className="absolute -inset-8"
        initial={{ filter: noLogin && !reduzido ? "blur(24px)" : `blur(${blur}px)` }}
        animate={{ filter: `blur(${blur}px)` }}
        transition={
          reduzido ? fade(true) : { duration: noLogin ? DUR_LOGIN : 0.45, ease: EASE_OUT }
        }
      >
        <picture>
          <source
            media="(max-width: 767px)"
            type="image/avif"
            srcSet="/bg/refeitorio-mobile.avif"
          />
          <source
            media="(max-width: 767px)"
            type="image/webp"
            srcSet="/bg/refeitorio-mobile.webp"
          />
          <source type="image/avif" srcSet="/bg/refeitorio.avif" />
          <img
            src="/bg/refeitorio.webp"
            alt=""
            fetchPriority="high"
            decoding="async"
            className="h-full w-full object-cover"
          />
        </picture>
      </motion.div>
      {/* Sobreposicao escura de 40%. */}
      <div className="absolute inset-0 bg-black/40" />
    </div>
  );
}
