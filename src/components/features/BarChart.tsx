"use client";

import { useMovimento } from "@/lib/use-movimento";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { EASE_OUT } from "@/lib/motion";

export interface Barra {
  chave: string;
  rotulo: string;
  /** Versao curta para telas estreitas. */
  rotuloCurto?: string;
  valor: number;
  maximo: number;
  legenda: string;
  atual: boolean;
}

const ALTURA = 200;
const LARGURA_BARRA = 44;

/**
 * Grafico de barras em SVG proprio. Barras translucidas; apenas a atual em azul solido.
 * Entram crescendo de baixo (scaleY), em cascata de 30ms, 280ms cada.
 */
export function BarChart({ barras, descricao }: { barras: Barra[]; descricao: string }) {
  const t = useMovimento();
  const coluna = 100 / Math.max(barras.length, 1);

  return (
    <figure className="flex flex-col gap-3">
      <div className="relative" style={{ height: ALTURA }}>
        {/* Linhas de guia */}
        {[0.25, 0.5, 0.75].map((f) => (
          <div
            key={f}
            aria-hidden
            className="absolute inset-x-0 border-t border-dashed border-white/8"
            style={{ bottom: `${f * 100}%` }}
          />
        ))}
        <svg
          role="img"
          aria-label={descricao}
          width="100%"
          height={ALTURA}
          className="relative block overflow-visible"
        >
          {barras.map((b, i) => {
            const proporcao = b.maximo > 0 ? b.valor / b.maximo : 0;
            const altura = Math.max(proporcao * (ALTURA - 8), 6);
            return (
              // Cada coluna e um svg aninhado posicionado em %; a barra fica centralizada nele.
              <svg key={b.chave} x={`${coluna * i + coluna / 2}%`} overflow="visible">
                {/* Trilho translucido de altura total */}
                <rect
                  x={-LARGURA_BARRA / 2}
                  y={0}
                  width={LARGURA_BARRA}
                  height={ALTURA}
                  rx={LARGURA_BARRA / 2}
                  fill="rgba(255,255,255,0.04)"
                />
                <motion.rect
                  x={-LARGURA_BARRA / 2}
                  y={ALTURA - altura}
                  width={LARGURA_BARRA}
                  height={altura}
                  rx={Math.min(LARGURA_BARRA / 2, altura / 2)}
                  fill={b.atual ? "var(--accent)" : "rgba(255,255,255,0.16)"}
                  stroke={b.atual ? "none" : "rgba(255,255,255,0.18)"}
                  strokeWidth={1}
                  style={{ transformBox: "fill-box", transformOrigin: "50% 100%" }}
                  initial={{ scaleY: 0, opacity: 0 }}
                  animate={{ scaleY: 1, opacity: 1 }}
                  transition={t({ duration: 0.28, ease: EASE_OUT, delay: i * 0.03 })}
                />
              </svg>
            );
          })}
        </svg>
      </div>
      <div
        className="grid text-center"
        style={{ gridTemplateColumns: `repeat(${barras.length}, minmax(0, 1fr))` }}
        aria-hidden
      >
        {barras.map((b) => (
          <div key={b.chave} className="flex min-w-0 flex-col items-center gap-0.5 px-1">
            <span
              className={cn(
                "tabular max-w-full truncate text-sm",
                b.atual ? "font-semibold text-primary" : "text-secondary",
              )}
            >
              <span className="sm:hidden">{b.rotuloCurto ?? b.rotulo}</span>
              <span className="hidden sm:inline">{b.rotulo}</span>
            </span>
            <span className="hidden max-w-full truncate text-xs text-secondary sm:block">
              {b.legenda}
            </span>
          </div>
        ))}
      </div>
      <table className="sr-only">
        <caption>{descricao}</caption>
        <tbody>
          {barras.map((b) => (
            <tr key={b.chave}>
              <th scope="row">{b.rotulo}</th>
              <td>{b.legenda}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
