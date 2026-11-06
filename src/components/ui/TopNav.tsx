"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { SPRING_SOFT } from "@/lib/motion";
import { SECOES, secaoAtiva } from "./navegacao";

/** Barra superior em pilula, centralizada. A aba ativa tem um vidro mais claro que desliza. */
export function TopNav({ className }: { className?: string }) {
  const pathname = usePathname();
  const ativa = secaoAtiva(pathname);

  return (
    <nav aria-label="Seções" className={cn("glass rounded-pill p-1", className)}>
      <ul className="flex items-center gap-0.5">
        {SECOES.map(({ href, rotulo, icone: Icone }) => {
          const atual = ativa?.href === href;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={atual ? "page" : undefined}
                className={cn(
                  "pressable focus-ring relative flex h-9 items-center gap-2 rounded-pill px-4 text-base",
                  atual ? "text-primary" : "text-secondary hover:text-primary",
                )}
              >
                {atual && (
                  <motion.span
                    layoutId="topnav-ativo"
                    className="absolute inset-0 rounded-pill bg-white/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]"
                    transition={SPRING_SOFT}
                  />
                )}
                <Icone size={16} strokeWidth={1.5} className="relative" aria-hidden />
                <span className="relative">{rotulo}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
