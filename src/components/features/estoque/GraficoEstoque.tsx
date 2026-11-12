"use client";

import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useId, useMemo, useRef, useState } from "react";
import { formatarDiaMes, type DataISO } from "@/domain/datas";
import { formatarNumero } from "@/domain/estoque";
import { escalaY } from "@/lib/escala";
import { EASE_OUT } from "@/lib/motion";

export interface SerieEstoque {
  id: string;
  nome: string;
  historico: Array<number | null>;
  projecao: Array<number | null>;
  ruptura: DataISO | null;
  dataLimitePedido: DataISO | null;
}

// Cores das linhas: azul de destaque primeiro, depois tons discretos que passam nos dois temas.
const CORES = [
  "var(--accent)",
  "var(--serie-lanche)",
  "var(--serie-biscoito)",
  "var(--success)",
  "var(--grafico-secundaria)",
  "var(--danger)",
];

const M = { topo: 16, base: 28, esquerda: 52, direita: 16 };
const ALTURA = 300;
const LARGURA = 900;

function caminho(pontos: Array<[number, number] | null>): string {
  let d = "";
  let aberto = false;
  for (const p of pontos) {
    if (!p) {
      aberto = false;
      continue;
    }
    d += `${aberto ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`;
    aberto = true;
  }
  return d;
}

/** Grafico dia x quantidade em estoque, com projecao tracejada ate a ruptura. */
export function GraficoEstoque({
  datas,
  series,
  recebimentos,
  hoje,
}: {
  datas: DataISO[];
  series: SerieEstoque[];
  recebimentos: Array<{ data: DataISO; quantidade: number }>;
  hoje: DataISO;
}) {
  const reduzido = useReducedMotion();
  const idTitulo = useId();
  const idRevelar = `revelar-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const svg = useRef<SVGSVGElement>(null);
  const [foco, setFoco] = useState<number | null>(null);
  const n = Math.max(1, datas.length - 1);
  const x = (i: number) => M.esquerda + (i / n) * (LARGURA - M.esquerda - M.direita);
  const maximo = Math.max(
    1,
    ...series.flatMap((s) =>
      [...s.historico, ...s.projecao].filter((v): v is number => v !== null),
    ),
  );
  const { teto, marcas } = escalaY(maximo, true);
  const y = (v: number) => M.topo + (1 - v / teto) * (ALTURA - M.topo - M.base);
  const indice = (d: DataISO | null) => (d ? datas.indexOf(d) : -1);
  const iHoje = indice(hoje);
  const recebidoPorData = useMemo(
    () => new Map(recebimentos.map((r) => [r.data, r.quantidade])),
    [recebimentos],
  );
  const passo = Math.max(1, Math.ceil(datas.length / 8));
  const transicao = reduzido ? { duration: 0 } : { duration: 0.28, ease: EASE_OUT };

  const aoMover = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = svg.current?.getBoundingClientRect();
    if (!r) return;
    const px = ((e.clientX - r.left) / r.width) * LARGURA;
    const i = Math.round(((px - M.esquerda) / (LARGURA - M.esquerda - M.direita)) * n);
    setFoco(Math.min(datas.length - 1, Math.max(0, i)));
  };

  if (series.length === 0) {
    return (
      <p className="py-16 text-center text-base text-secondary">
        Escolha produtos ou categorias para ver o gráfico.
      </p>
    );
  }

  const descricao = series
    .map((s) => {
      const ultimo = [...s.historico].reverse().find((v) => v !== null);
      return `${s.nome}: ${formatarNumero(ultimo ?? 0)} hoje${s.ruptura ? `, ruptura prevista em ${formatarDiaMes(s.ruptura)}` : ""}`;
    })
    .join("; ");

  return (
    <figure className="relative">
      <svg
        ref={svg}
        viewBox={`0 0 ${LARGURA} ${ALTURA}`}
        className="h-[260px] w-full md:h-[300px]"
        preserveAspectRatio="none"
        role="img"
        aria-labelledby={idTitulo}
        onPointerMove={aoMover}
        onPointerLeave={() => setFoco(null)}
      >
        <title id={idTitulo}>{`Estoque por dia. ${descricao}.`}</title>
        {/* Primeira carga: as linhas se desenham da esquerda para a direita em 400ms. */}
        <defs>
          <clipPath id={idRevelar}>
            <m.rect
              x={0}
              y={0}
              height={ALTURA}
              initial={reduzido ? false : { width: 0 }}
              animate={{ width: LARGURA }}
              transition={reduzido ? { duration: 0 } : { duration: 0.4, ease: EASE_OUT }}
            />
          </clipPath>
        </defs>
        {marcas.map((v) => (
          <g key={v}>
            <line
              x1={M.esquerda}
              x2={LARGURA - M.direita}
              y1={y(v)}
              y2={y(v)}
              stroke="var(--grafico-grade)"
              vectorEffect="non-scaling-stroke"
            />
            <text
              x={M.esquerda - 8}
              y={y(v)}
              textAnchor="end"
              dominantBaseline="middle"
              className="tabular fill-[var(--text-secondary)] text-[11px]"
            >
              {formatarNumero(v)}
            </text>
          </g>
        ))}
        {datas.map((d, i) =>
          i % passo === 0 ? (
            <text
              key={d}
              x={x(i)}
              y={ALTURA - 8}
              textAnchor="middle"
              className="tabular fill-[var(--text-secondary)] text-[11px]"
            >
              {formatarDiaMes(d)}
            </text>
          ) : null,
        )}
        {/* Recebimentos: triangulos no eixo X. */}
        {datas.map((d, i) =>
          recebidoPorData.has(d) ? (
            <path
              key={`r-${d}`}
              d={`M${x(i)},${ALTURA - M.base - 1} l-5,8 l10,0 z`}
              fill="var(--success)"
              data-testid="marca-recebimento"
            />
          ) : null,
        )}
        {iHoje >= 0 && (
          <g>
            <line
              x1={x(iHoje)}
              x2={x(iHoje)}
              y1={M.topo}
              y2={ALTURA - M.base}
              stroke="var(--grafico-eixo)"
              vectorEffect="non-scaling-stroke"
            />
            <text
              x={x(iHoje) + 4}
              y={M.topo + 10}
              className="fill-[var(--text-secondary)] text-[11px]"
            >
              Hoje
            </text>
          </g>
        )}
        {series.map((s, k) => {
          const cor = CORES[k % CORES.length];
          const historico = s.historico.map((v, i) =>
            v === null ? null : ([x(i), y(v)] as [number, number]),
          );
          const projecao = s.projecao.map((v, i) =>
            v === null ? null : ([x(i), y(v)] as [number, number]),
          );
          const iRuptura = indice(s.ruptura);
          const iLimite = indice(s.dataLimitePedido);
          return (
            <g key={s.id}>
              {iLimite >= 0 && (
                <line
                  x1={x(iLimite)}
                  x2={x(iLimite)}
                  y1={M.topo}
                  y2={ALTURA - M.base}
                  stroke={cor}
                  strokeOpacity={0.5}
                  strokeWidth={1}
                  strokeDasharray="2 3"
                  vectorEffect="non-scaling-stroke"
                  data-testid="linha-limite-pedido"
                />
              )}
              <m.path
                d={caminho(historico)}
                fill="none"
                stroke={cor}
                strokeWidth={2}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                clipPath={`url(#${idRevelar})`}
                initial={false}
                animate={{ d: caminho(historico) }}
                transition={transicao}
              />
              <m.path
                d={caminho(projecao)}
                fill="none"
                stroke={cor}
                strokeWidth={2}
                strokeDasharray="6 5"
                vectorEffect="non-scaling-stroke"
                data-testid="linha-projecao"
                initial={false}
                animate={{ d: caminho(projecao) }}
                transition={transicao}
              />
              {iRuptura >= 0 && (
                <circle
                  cx={x(iRuptura)}
                  cy={y(0)}
                  r={4}
                  fill={cor}
                  stroke="var(--fundo-base)"
                  strokeWidth={1.5}
                  data-testid="ponto-ruptura"
                />
              )}
            </g>
          );
        })}
        {foco !== null && (
          <line
            x1={x(foco)}
            x2={x(foco)}
            y1={M.topo}
            y2={ALTURA - M.base}
            stroke="var(--grafico-eixo)"
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      {foco !== null && (
        <div
          role="presentation"
          className="pointer-events-none absolute top-2 z-10 min-w-40 -translate-x-1/2 rounded-[12px] border border-line bg-menu px-3 py-2 text-sm shadow-panel"
          style={{ left: `${(x(foco) / LARGURA) * 100}%` }}
        >
          <p className="font-semibold">{formatarDiaMes(datas[foco])}</p>
          {series.map((s, k) => {
            const v = s.historico[foco] ?? s.projecao[foco];
            return (
              <p key={s.id} className="tabular flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="size-2 rounded-pill"
                    style={{ background: CORES[k % CORES.length] }}
                  />
                  {s.nome}
                </span>
                <span>{v === null || v === undefined ? "–" : formatarNumero(Math.round(v))}</span>
              </p>
            );
          })}
          {recebidoPorData.has(datas[foco]) && (
            <p className="mt-1 text-success-text">
              Recebimento de {formatarNumero(recebidoPorData.get(datas[foco])!)}
            </p>
          )}
        </div>
      )}
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-secondary">
        {series.map((s, k) => (
          <span key={s.id} className="inline-flex items-center gap-1.5">
            <span
              className="h-0.5 w-4 rounded-pill"
              style={{ background: CORES[k % CORES.length] }}
            />
            {s.nome}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-dashed border-tinta/50" /> Projeção
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-0 border-x-[5px] border-b-[8px] border-x-transparent border-b-success" />
          Recebimento
        </span>
      </figcaption>
    </figure>
  );
}
