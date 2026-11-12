"use client";

import { useMovimento } from "@/lib/use-movimento";
import * as m from "motion/react-m";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { escalaY } from "@/lib/escala";
import { EASE_IN_OUT, EASE_OUT } from "@/lib/motion";

export interface SerieLinha {
  nome: string;
  valores: number[];
  /** "principal": azul solido com area; "referencia": tracejada, translucida. */
  tom: "principal" | "referencia";
}

export interface LineChartProps {
  rotulos: string[];
  /** Versao curta dos rotulos para telas estreitas. */
  rotulosCurtos?: string[];
  /** Texto pequeno abaixo de cada rotulo (ex.: "Entregue"). */
  legendas?: string[];
  series: SerieLinha[];
  /** Indice do ponto em destaque (hoje). */
  destaque?: number;
  /** Formata valores no eixo e na dica. */
  formatar?: (v: number) => string;
  /** Teto minimo do eixo Y (ex.: 5 dias letivos). */
  minimoTeto?: number;
  /** Valores sao contagens: marcas do eixo so em inteiros. */
  inteiros?: boolean;
  descricao: string;
  altura?: number;
  /**
   * "reta" (padrao): segmentos retos entre os pontos, honesto para contagens e
   * valores diarios. "suave": curva monotona, para series continuas.
   */
  curva?: "reta" | "suave";
}

const MARGEM = { topo: 12, base: 8, esquerda: 44, direita: 12 };

/**
 * Curva monotona (Fritsch-Carlson): passa por todos os pontos, sem ultrapassar
 * os valores vizinhos. Evita a "barriga" abaixo de zero de curvas comuns.
 */
function caminhoSuave(p: Array<[number, number]>): string {
  if (p.length === 0) return "";
  if (p.length === 1) return `M${p[0][0]},${p[0][1]}`;
  const n = p.length;
  const dx = p.slice(1).map((q, i) => q[0] - p[i][0]);
  const inc = p.slice(1).map((q, i) => (q[1] - p[i][1]) / dx[i]);
  const tg = p.map((_, i) =>
    i === 0
      ? inc[0]
      : i === n - 1
        ? inc[n - 2]
        : inc[i - 1] * inc[i] <= 0
          ? 0
          : (inc[i - 1] + inc[i]) / 2,
  );
  for (let i = 0; i < n - 1; i++) {
    if (inc[i] === 0) {
      tg[i] = 0;
      tg[i + 1] = 0;
      continue;
    }
    const a = tg[i] / inc[i];
    const b = tg[i + 1] / inc[i];
    const h = a * a + b * b;
    if (h > 9) {
      const t = 3 / Math.sqrt(h);
      tg[i] = t * a * inc[i];
      tg[i + 1] = t * b * inc[i];
    }
  }
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${(p[i][0] + h).toFixed(1)},${(p[i][1] + tg[i] * h).toFixed(1)} ${(p[i + 1][0] - h).toFixed(1)},${(p[i + 1][1] - tg[i + 1] * h).toFixed(1)} ${p[i + 1][0].toFixed(1)},${p[i + 1][1].toFixed(1)}`;
  }
  return d;
}

/**
 * Grafico de linha em SVG proprio. A linha principal e desenhada da esquerda para
 * a direita (600ms) com area translucida; a de referencia e tracejada. Passar o
 * ponteiro mostra os valores do ponto mais proximo. Uma tabela oculta descreve
 * os dados para leitores de tela.
 */
export function LineChart({
  rotulos,
  rotulosCurtos,
  legendas,
  series,
  destaque,
  formatar = (v) => String(Math.round(v * 100) / 100),
  minimoTeto = 1,
  inteiros = false,
  descricao,
  altura = 220,
  curva = "reta",
}: LineChartProps) {
  const t = useMovimento();
  const idGradiente = useId();
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(0);
  const [foco, setFoco] = useState<number | null>(null);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => setLargura(el.clientWidth);
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const n = rotulos.length;
  const maximo = Math.max(minimoTeto, ...series.flatMap((s) => s.valores));
  const { teto, marcas: guias } = escalaY(maximo, inteiros);
  const area = {
    w: Math.max(0, largura - MARGEM.esquerda - MARGEM.direita),
    h: altura - MARGEM.topo - MARGEM.base,
  };
  const x = (i: number) => MARGEM.esquerda + (n <= 1 ? area.w / 2 : (i / (n - 1)) * area.w);
  const y = (v: number) => MARGEM.topo + area.h - (v / teto) * area.h;

  const aoMover = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const rel = (e.clientX - r.left - MARGEM.esquerda) / Math.max(area.w, 1);
    setFoco(Math.min(n - 1, Math.max(0, Math.round(rel * (n - 1)))));
  };

  return (
    <figure className="flex flex-col gap-3">
      <div ref={caixa} className="relative" style={{ height: altura }}>
        {largura > 0 && (
          <svg
            role="img"
            aria-label={descricao}
            width={largura}
            height={altura}
            className="block overflow-visible"
            onPointerMove={aoMover}
            onPointerLeave={() => setFoco(null)}
          >
            <defs>
              <linearGradient id={idGradiente} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
              </linearGradient>
            </defs>

            {guias.map((g) => (
              <g key={g}>
                <line
                  x1={MARGEM.esquerda}
                  x2={MARGEM.esquerda + area.w}
                  y1={y(g)}
                  y2={y(g)}
                  stroke="var(--grafico-grade)"
                  strokeDasharray={g === 0 ? undefined : "3 5"}
                />
                <text
                  x={MARGEM.esquerda - 10}
                  y={y(g)}
                  dy="0.32em"
                  textAnchor="end"
                  className="tabular fill-tinta/50 text-[11px]"
                >
                  {formatar(g)}
                </text>
              </g>
            ))}

            {destaque !== undefined && destaque >= 0 && destaque < n && (
              <line
                x1={x(destaque)}
                x2={x(destaque)}
                y1={MARGEM.topo}
                y2={MARGEM.topo + area.h}
                stroke="var(--accent)"
                strokeOpacity={0.35}
                strokeDasharray="2 4"
              />
            )}

            {series.map((s, si) => {
              const pontos = s.valores.map((v, i) => [x(i), y(v)] as [number, number]);
              const d =
                curva === "suave"
                  ? caminhoSuave(pontos)
                  : pontos
                      .map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`)
                      .join(" ");
              const principal = s.tom === "principal";
              return (
                <g key={s.nome}>
                  {principal && pontos.length > 1 && (
                    <m.path
                      d={`${d} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`}
                      fill={`url(#${idGradiente})`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={t({ duration: 0.5, ease: EASE_OUT, delay: 0.25 })}
                    />
                  )}
                  <m.path
                    d={d}
                    fill="none"
                    stroke={principal ? "var(--accent)" : "var(--grafico-secundaria)"}
                    strokeWidth={principal ? 2.25 : 1.5}
                    strokeDasharray={principal ? undefined : "5 5"}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={principal ? { pathLength: 0, opacity: 0 } : { opacity: 0 }}
                    animate={principal ? { pathLength: 1, opacity: 1 } : { opacity: 1 }}
                    transition={t({ duration: 0.6, ease: EASE_IN_OUT, delay: si * 0.08 })}
                  />
                  {principal &&
                    pontos.map(([px, py], i) => (
                      <m.circle
                        key={i}
                        cx={px}
                        cy={py}
                        r={i === destaque || i === foco ? 5 : 3}
                        fill={i === destaque ? "var(--accent)" : "var(--fundo-base)"}
                        stroke="var(--accent)"
                        strokeWidth={2}
                        initial={{ opacity: 0, scale: 0.6 }}
                        animate={{ opacity: 1, scale: 1 }}
                        style={{ transformBox: "fill-box", transformOrigin: "center" }}
                        transition={t({
                          duration: 0.2,
                          ease: EASE_OUT,
                          delay: 0.15 + (i / Math.max(n - 1, 1)) * 0.5,
                        })}
                      />
                    ))}
                </g>
              );
            })}

            {foco !== null && (
              <line
                x1={x(foco)}
                x2={x(foco)}
                y1={MARGEM.topo}
                y2={MARGEM.topo + area.h}
                stroke="var(--grafico-eixo)"
                pointerEvents="none"
              />
            )}
          </svg>
        )}

        {foco !== null && largura > 0 && (
          <div
            aria-hidden
            className="pointer-events-none absolute top-0 z-10 min-w-36 -translate-x-1/2 rounded-[12px] border border-line bg-menu px-3 py-2 shadow-panel"
            style={{
              left: Math.min(Math.max(x(foco), 80), largura - 80),
            }}
          >
            <p className="text-xs text-secondary">{rotulos[foco]}</p>
            {series.map((s) => (
              <p key={s.nome} className="mt-0.5 flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-1.5 text-secondary">
                  <span
                    className={cn(
                      "inline-block h-0.5 w-3 rounded-pill",
                      s.tom === "principal" ? "bg-accent" : "bg-tinta/45",
                    )}
                  />
                  {s.nome}
                </span>
                <span className="tabular text-primary">{formatar(s.valores[foco] ?? 0)}</span>
              </p>
            ))}
          </div>
        )}
      </div>

      <div
        aria-hidden
        className="grid text-center"
        style={{
          gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`,
          // Alinha as colunas de rotulo com os pontos (que comecam depois do eixo Y).
          marginLeft: MARGEM.esquerda - area.w / Math.max(n - 1, 1) / 2,
          marginRight: MARGEM.direita - area.w / Math.max(n - 1, 1) / 2,
        }}
      >
        {rotulos.map((r, i) => (
          <div key={r + i} className="flex min-w-0 flex-col items-center gap-0.5 px-0.5">
            <span
              className={cn(
                "tabular max-w-full truncate text-sm",
                i === destaque ? "font-semibold text-primary" : "text-secondary",
              )}
            >
              <span className="sm:hidden">{rotulosCurtos?.[i] ?? r}</span>
              <span className="hidden sm:inline">{r}</span>
            </span>
            {legendas && (
              <span className="hidden max-w-full truncate text-xs text-secondary sm:block">
                {legendas[i]}
              </span>
            )}
          </div>
        ))}
      </div>

      {series.length > 1 && (
        <div aria-hidden className="flex flex-wrap gap-4 text-xs text-secondary">
          {series.map((s) => (
            <span key={s.nome} className="inline-flex items-center gap-1.5">
              <span
                className={cn(
                  "inline-block h-0.5 w-4 rounded-pill",
                  s.tom === "principal" ? "bg-accent" : "border-t border-dashed border-tinta/50",
                )}
              />
              {s.nome}
            </span>
          ))}
        </div>
      )}

      <table className="sr-only">
        <caption>{descricao}</caption>
        <thead>
          <tr>
            <th scope="col">Ponto</th>
            {series.map((s) => (
              <th key={s.nome} scope="col">
                {s.nome}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rotulos.map((r, i) => (
            <tr key={r + i}>
              <th scope="row">
                {r}
                {legendas ? ` (${legendas[i]})` : ""}
              </th>
              {series.map((s) => (
                <td key={s.nome}>{formatar(s.valores[i] ?? 0)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
