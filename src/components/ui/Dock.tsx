"use client";

import { useMovimento } from "@/lib/use-movimento";
import * as m from "motion/react-m";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { EASE_OUT, SPRING_INDICADOR } from "@/lib/motion";
import { SECOES, secaoAtiva, tiposDeTransicao } from "./navegacao";
import { marcarDestino, useCaminhoAtivo } from "./use-destino";

/**
 * Dock de icones circulares dentro de uma pilula de vidro. Vertical a esquerda a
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
        "glass fixed z-30 rounded-pill p-1.5",
        "inset-x-0 bottom-4 mx-auto w-max",
        "md:inset-x-auto md:top-1/2 md:bottom-auto md:left-6 md:mx-0 md:-translate-y-1/2",
      )}
    >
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
                  atual ? "text-[#16171a]" : "text-secondary hover:bg-white/10 hover:text-primary",
                )}
              >
                {atual && (
                  <m.span
                    layoutId="dock-ativo"
                    className="absolute inset-0 rounded-pill bg-linear-to-b from-white to-[#e6e8ec] shadow-[inset_0_1px_0_#fff,0_2px_10px_rgba(0,0,0,0.25)]"
                    transition={SPRING_INDICADOR}
                  />
                )}
                <Icone size={20} strokeWidth={1.5} className="relative" aria-hidden />
              </Link>
              <span
                role="tooltip"
                className={cn(
                  "pointer-events-none absolute top-1/2 left-[calc(100%+12px)] hidden -translate-y-1/2 rounded-pill bg-[#1d1e22]/95 px-2.5 py-1 text-xs whitespace-nowrap text-primary opacity-0 shadow-panel md:block",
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
    </m.nav>
  );
}
