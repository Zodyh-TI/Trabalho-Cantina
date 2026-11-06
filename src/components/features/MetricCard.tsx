"use client";

import { useMovimento } from "@/lib/use-movimento";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect } from "react";
import { cn } from "@/lib/cn";
import { DUR_BASE, EASE_OUT } from "@/lib/motion";

/** Numero que conta de 0 ate o valor (600ms) sem re-renderizar o React a cada quadro. */
export function NumeroAnimado({ valor, atraso = 0 }: { valor: number; atraso?: number }) {
  const reduzido = useReducedMotion();
  const mv = useMotionValue(reduzido ? valor : 0);
  const texto = useTransform(mv, (v) => Math.round(v).toString());

  useEffect(() => {
    if (reduzido) {
      mv.set(valor);
      return;
    }
    const controle = animate(mv, valor, { duration: 0.6, delay: atraso, ease: EASE_OUT });
    return () => controle.stop();
  }, [valor, atraso, reduzido, mv]);

  return <motion.span className="tabular">{texto}</motion.span>;
}

/** Micro linha de tendencia. */
export function Sparkline({ serie, className }: { serie: number[]; className?: string }) {
  if (serie.length < 2) return null;
  const largura = 72;
  const altura = 24;
  const max = Math.max(...serie, 1);
  const min = Math.min(...serie, 0);
  const passo = largura / (serie.length - 1);
  const y = (v: number) => altura - 2 - ((v - min) / (max - min || 1)) * (altura - 4);
  const pontos = serie.map((v, i) => `${(i * passo).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg
      viewBox={`0 0 ${largura} ${altura}`}
      width={largura}
      height={altura}
      aria-hidden
      className={cn("shrink-0 overflow-visible", className)}
    >
      <polyline
        points={pontos}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.55}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={(serie.length - 1) * passo}
        cy={y(serie[serie.length - 1])}
        r={2}
        fill="currentColor"
      />
    </svg>
  );
}

export interface MetricCardProps {
  titulo: string;
  icone: React.ReactNode;
  indice: number;
  tendencia?: number[];
  children: React.ReactNode;
  rodape?: React.ReactNode;
  className?: string;
}

/** Card de metrica em vidro. Entra em cascata (40ms entre cards). */
export function MetricCard({
  titulo,
  icone,
  indice,
  tendencia,
  children,
  rodape,
  className,
}: MetricCardProps) {
  const t = useMovimento();
  return (
    <motion.article
      initial={{ opacity: 0, y: 8, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={t({ duration: DUR_BASE, ease: EASE_OUT, delay: indice * 0.04 })}
      className={cn("glass flex min-h-[148px] flex-col rounded-card p-4", className)}
    >
      <div className="flex items-center justify-between">
        <span className="inline-flex size-8 items-center justify-center rounded-pill bg-white/10 text-primary">
          {icone}
        </span>
        {tendencia && <Sparkline serie={tendencia} className="text-primary" />}
      </div>
      <h2 className="mt-3 text-sm font-medium text-secondary">{titulo}</h2>
      <div className="mt-1 min-w-0">{children}</div>
      {rodape && <div className="mt-auto pt-3">{rodape}</div>}
    </motion.article>
  );
}
