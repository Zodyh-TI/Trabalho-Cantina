"use client";

import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { SPRING_INDICADOR } from "@/lib/motion";
import { useMovimento } from "@/lib/use-movimento";
import { LiquidGlass } from "./LiquidGlass";
import { SECOES, secaoAtiva, tiposDeTransicao } from "./navegacao";
import { marcarDestino, useCaminhoAtivo } from "./use-destino";

/**
 * Barra superior em pilula de Liquid Glass (regular), centralizada. A aba ativa e uma
 * gota de vidro clear que desliza no clique, esticando no meio do trajeto (scaleX 1.15),
 * e a troca de pagina segue o fluxo na direcao da aba escolhida.
 */
export function TopNav({ className }: { className?: string }) {
  const pathname = usePathname();
  const ativa = secaoAtiva(useCaminhoAtivo());
  const t = useMovimento();
  const reduzido = useReducedMotion();

  return (
    <LiquidGlass
      as="nav"
      variant="regular"
      radius="pill"
      aria-label="Seções"
      className={cn("rounded-pill p-1", className)}
    >
      <ul className="flex items-center gap-0.5">
        {SECOES.map(({ href, rotulo, icone: Icone }) => {
          const atual = ativa?.href === href;
          return (
            <li key={href}>
              <Link
                href={href}
                transitionTypes={tiposDeTransicao(pathname, href)}
                onNavigate={() => marcarDestino(href)}
                aria-current={secaoAtiva(pathname)?.href === href ? "page" : undefined}
                // Entre 768 e 1279px so o icone aparece (seis abas); o nome continua acessivel.
                aria-label={rotulo}
                title={rotulo}
                className={cn(
                  "pressable focus-ring relative flex h-9 items-center gap-2 rounded-pill px-3 text-base xl:px-4",
                  atual ? "text-primary" : "text-secondary hover:text-primary",
                )}
              >
                {atual && (
                  <m.span
                    layoutId="topnav-ativo"
                    className="absolute inset-0"
                    transition={SPRING_INDICADOR}
                  >
                    {/* Gota: estica no meio do deslocamento e volta com mola. */}
                    <m.span
                      key={href}
                      className="block size-full"
                      initial={{ scaleX: 1 }}
                      animate={reduzido ? { scaleX: 1 } : { scaleX: [1, 1.15, 1] }}
                      transition={t({ duration: SPRING_INDICADOR.duration, times: [0, 0.5, 1] })}
                    >
                      <LiquidGlass
                        as="span"
                        variant="clear"
                        radius="pill"
                        className="block size-full rounded-pill"
                      />
                    </m.span>
                  </m.span>
                )}
                <Icone size={16} strokeWidth={1.5} className="relative" aria-hidden />
                <span className="relative hidden xl:inline">{rotulo}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </LiquidGlass>
  );
}
