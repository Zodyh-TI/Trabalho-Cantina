"use client";

import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { EVENTO_FUNDO } from "@/lib/transicao";
import { DUR_LOGIN, EASE_OUT, fade } from "@/lib/motion";

/**
 * Foto do refeitorio em tela cheia, escurecida, atras de todos os paineis.
 * No login fica desfocada (24px -> 8px na entrada); no app desfoca um pouco mais.
 */
export function Fundo() {
  const pathname = usePathname();
  const reduzido = useReducedMotion();
  const [transicao, setTransicao] = useState(false);
  const [rotaAnterior, setRotaAnterior] = useState(pathname);
  if (rotaAnterior !== pathname) {
    setRotaAnterior(pathname);
    setTransicao(false);
  }
  const noLogin = pathname === "/login";
  // Na transicao do login para o painel o fundo desfoca mais, e assenta em 14px no app.
  const blur = noLogin ? (transicao ? 18 : 8) : 14;

  useEffect(() => {
    const desfocar = () => setTransicao(true);
    window.addEventListener(EVENTO_FUNDO, desfocar);
    return () => window.removeEventListener(EVENTO_FUNDO, desfocar);
  }, []);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#141518]"
    >
      <m.div
        className="absolute -inset-8"
        initial={{ filter: noLogin ? "blur(24px)" : `blur(${blur}px)` }}
        animate={{ filter: `blur(${blur}px)` }}
        transition={
          reduzido
            ? fade(true)
            : { duration: noLogin && !transicao ? DUR_LOGIN : 0.45, ease: EASE_OUT }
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
      </m.div>
      {/* Sobreposicao escura de 40%. */}
      <div className="absolute inset-0 bg-black/40" />
    </div>
  );
}
