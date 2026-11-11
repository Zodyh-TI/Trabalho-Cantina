"use client";

import * as m from "motion/react-m";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { SPRING_INDICADOR } from "@/lib/motion";
import { GlassView } from "./GlassView";
import { SECOES, secaoAtiva, tiposDeTransicao } from "./navegacao";
import { marcarDestino, useCaminhoAtivo } from "./use-destino";

/**
 * Barra superior em pilula de vidro, centralizada. A aba ativa e um vidro mais claro
 * que desliza no clique (antes da pagina chegar) e a troca de pagina segue o fluxo
 * na direcao da aba escolhida.
 */
export function TopNav({ className }: { className?: string }) {
  const pathname = usePathname();
  const ativa = secaoAtiva(useCaminhoAtivo());

  return (
    <GlassView as="nav" aria-label="Seções" className={cn("rounded-pill p-1", className)}>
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
                    className="absolute inset-0 rounded-pill bg-linear-to-b from-white/22 to-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.35),inset_0_-1px_0_rgba(255,255,255,0.06),0_2px_10px_rgba(0,0,0,0.18)]"
                    transition={SPRING_INDICADOR}
                  />
                )}
                <Icone size={16} strokeWidth={1.5} className="relative" aria-hidden />
                <span className="relative hidden xl:inline">{rotulo}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </GlassView>
  );
}
