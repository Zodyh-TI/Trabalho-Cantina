"use client";

import { useMovimento } from "@/lib/use-movimento";
import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { EASE_OUT, SPRING_INDICADOR } from "@/lib/motion";
import { LiquidGlass } from "./LiquidGlass";
import { SECOES, secaoAtiva, tiposDeTransicao } from "./navegacao";
import { marcarDestino, useCaminhoAtivo } from "./use-destino";

/**
 * Dock de icones circulares dentro de uma pilula de Liquid Glass (regular). Vertical a esquerda a
 * partir de 768px; abaixo disso vira barra inferior. O item ativo e um circulo branco.
 */
export function Dock({
  rodape,
  animarEntrada = false,
  entradaLonga = false,
}: {
  rodape?: React.ReactNode;
  /** Entra pela esquerda (no celular, por baixo). */
  animarEntrada?: boolean;
  /** Vindo do login: mais longa e depois da barra superior. */
  entradaLonga?: boolean;
}) {
  const pathname = usePathname();
  const t = useMovimento();
  const reduzido = useReducedMotion();
  const ativa = secaoAtiva(useCaminhoAtivo());

  return (
    <m.nav
      aria-label="Navegação rápida"
      initial={animarEntrada ? { opacity: 0, x: entradaLonga ? -24 : -16 } : false}
      animate={{ opacity: 1, x: 0 }}
      transition={t({
        duration: entradaLonga ? 0.7 : 0.3,
        ease: EASE_OUT,
        delay: animarEntrada ? (entradaLonga ? 0.12 : 0.05) : 0,
      })}
      className={cn(
        "fixed z-30",
        "inset-x-0 bottom-4 mx-auto w-max",
        "md:inset-x-auto md:top-1/2 md:bottom-auto md:left-6 md:mx-0 md:-translate-y-1/2",
      )}
    >
      <LiquidGlass variant="regular" radius="pill" className="rounded-pill p-1.5">
        <ul className="flex items-center gap-1 md:flex-col">
          {SECOES.map(({ href, rotulo, icone: Icone }) => {
            const atual = ativa?.href === href;
            return (
              <li key={href} className="group relative">
                <Link
                  href={href}
                  transitionTypes={tiposDeTransicao(pathname, href)}
                  onNavigate={() => marcarDestino(href)}
                  aria-label={rotulo}
                  aria-current={secaoAtiva(pathname)?.href === href ? "page" : undefined}
                  className={cn(
                    "pressable focus-ring relative flex size-11 items-center justify-center rounded-pill",
                    atual
                      ? "text-sobre-solido"
                      : "text-secondary hover:bg-tinta/10 hover:text-primary",
                  )}
                >
                  {atual && (
                    <m.span
                      layoutId="dock-ativo"
                      className="absolute inset-0"
                      transition={SPRING_INDICADOR}
                    >
                      <m.span
                        key={href}
                        className="block size-full rounded-pill bg-solido shadow-panel"
                        initial={{ scale: 1 }}
                        animate={reduzido ? { scale: 1 } : { scale: [1, 1.15, 1] }}
                        transition={t({ duration: SPRING_INDICADOR.duration, times: [0, 0.5, 1] })}
                      />
                    </m.span>
                  )}
                  <Icone size={20} strokeWidth={1.5} className="relative" aria-hidden />
                </Link>
                <span
                  role="tooltip"
                  className={cn(
                    "pointer-events-none absolute top-1/2 left-[calc(100%+12px)] hidden -translate-y-1/2 rounded-pill bg-menu px-2.5 py-1 text-xs whitespace-nowrap text-primary opacity-0 shadow-panel md:block",
                    "transition-opacity duration-150 ease-out group-hover:opacity-100 group-has-[:focus-visible]:opacity-100",
                  )}
                >
                  {rotulo}
                </span>
              </li>
            );
          })}
          {rodape && (
            <li className="flex items-center md:mt-1 md:border-t md:border-line md:pt-1.5">
              {rodape}
            </li>
          )}
        </ul>
      </LiquidGlass>
    </m.nav>
  );
}
