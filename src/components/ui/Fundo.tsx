"use client";

import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { DUR_LOGIN, EASE_OUT, fade } from "@/lib/motion";

/** Desfoque fixo da foto. Nao muda entre rotas: animar blur em tela cheia trava. */
const BLUR = 12;

/**
 * Foto do refeitorio em tela cheia, escurecida, atras de todos os paineis.
 * So na primeira carga do login o desfoque vai de 24px ao valor fixo.
 */
export function Fundo() {
  const pathname = usePathname();
  const reduzido = useReducedMotion();
  const [comecouNoLogin] = useState(() => pathname === "/login");

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-fundo-base"
    >
      <m.div
        className="absolute -inset-8"
        initial={{ filter: `blur(${comecouNoLogin ? 24 : BLUR}px)` }}
        animate={{ filter: `blur(${BLUR}px)` }}
        transition={reduzido ? fade(true) : { duration: DUR_LOGIN, ease: EASE_OUT }}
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
            style={{ filter: "brightness(var(--fundo-brilho))" }}
          />
        </picture>
      </m.div>
      {/* Sobreposicao: escura de 40% no tema escuro, branca de 30% no claro. */}
      <div className="absolute inset-0" style={{ background: "var(--fundo-sobreposicao)" }} />
    </div>
  );
}
