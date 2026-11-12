"use client";

import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { CabecalhoPainel } from "@/components/ui/GlassPanel";
import { Segmented } from "@/components/ui/Segmented";
import { NOMES_MES } from "@/domain/datas";
import { formatarReais } from "@/domain/estoque";
import type { Categoria } from "@/domain/menu-rules";
import { escalaY } from "@/lib/escala";
import { EASE_OUT } from "@/lib/motion";

export interface MesGastoUI {
  mes: string;
  porCategoria: Record<Categoria, number>;
  total: number;
  projecao: number;
  atual: boolean;
}

const CATEGORIAS: Array<{ id: Categoria; nome: string; cor: string }> = [
  { id: "LANCHE", nome: "Lanche", cor: "var(--serie-lanche)" },
  { id: "BEBIDA", nome: "Bebida", cor: "var(--serie-bebida)" },
  { id: "BISCOITO", nome: "Biscoito", cor: "var(--serie-biscoito)" },
];

const L = 640;
const A = 240;
const M = { topo: 12, base: 26, esquerda: 64, direita: 8 };

const curto = (mes: string) => NOMES_MES[Number(mes.slice(5, 7)) - 1].slice(0, 3);

/** Gastos por mes do ano letivo, empilhados por categoria, em R$. */
export function GraficoGastos({
  modo,
  meses,
  resumo,
}: {
  modo: "consumo" | "compras";
  meses: MesGastoUI[];
  resumo: { mesAtual: number; variacao: number | null; custoPorAluno: number | null };
}) {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();
  const reduzido = useReducedMotion();
  const idTitulo = useId();
  const [foco, setFoco] = useState<number | null>(null);
  const maximo = Math.max(1, ...meses.map((x) => x.total + x.projecao));
  const { teto, marcas } = escalaY(maximo / 100, false);
  const y = (centavos: number) => M.topo + (1 - centavos / 100 / teto) * (A - M.topo - M.base);
  const largura = (L - M.esquerda - M.direita) / Math.max(1, meses.length);
  const barra = Math.min(36, largura * 0.6);

  const trocar = (novo: "consumo" | "compras") => {
    const p = new URLSearchParams(params.toString());
    p.set("gastos", novo);
    router.replace(`${caminho}?${p.toString()}`, { scroll: false });
  };

  const variacao =
    resumo.variacao === null
      ? "Sem mês anterior"
      : `${resumo.variacao > 0 ? "+" : ""}${resumo.variacao.toLocaleString("pt-BR")}% sobre o mês anterior`;

  return (
    <div className="flex flex-col gap-4">
      <CabecalhoPainel
        id="titulo-grafico"
        titulo="Gastos"
        legenda={
          modo === "consumo"
            ? "Custo do que foi entregue, pelo custo de cada lote baixado."
            : "Soma dos recebimentos de estoque."
        }
        acao={
          <Segmented
            rotulo="Tipo de gasto"
            tamanho="sm"
            valor={modo}
            onChange={trocar}
            opcoes={[
              { valor: "consumo", rotulo: "Consumo" },
              { valor: "compras", rotulo: "Compras" },
            ]}
          />
        }
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_180px]">
        <figure className="relative min-w-0">
          <svg
            viewBox={`0 0 ${L} ${A}`}
            className="h-[220px] w-full"
            preserveAspectRatio="none"
            role="img"
            aria-labelledby={idTitulo}
            onPointerLeave={() => setFoco(null)}
          >
            <title id={idTitulo}>
              {`Gastos por mês. ${meses.map((x) => `${curto(x.mes)}: ${formatarReais(x.total)}`).join("; ")}.`}
            </title>
            {marcas.map((v) => (
              <g key={v}>
                <line
                  x1={M.esquerda}
                  x2={L - M.direita}
                  y1={y(v * 100)}
                  y2={y(v * 100)}
                  stroke="var(--grafico-grade)"
                  vectorEffect="non-scaling-stroke"
                />
                <text
                  x={M.esquerda - 8}
                  y={y(v * 100)}
                  textAnchor="end"
                  dominantBaseline="middle"
                  className="tabular fill-[var(--text-secondary)] text-[11px]"
                >
                  {formatarReais(v * 100).replace(",00", "")}
                </text>
              </g>
            ))}
            {meses.map((x, i) => {
              const cx = M.esquerda + largura * i + largura / 2;
              let base = 0;
              return (
                <g key={x.mes} onPointerEnter={() => setFoco(i)} data-testid={`barra-${x.mes}`}>
                  <rect
                    x={cx - largura / 2}
                    y={M.topo}
                    width={largura}
                    height={A - M.topo - M.base}
                    fill="transparent"
                  />
                  {CATEGORIAS.map((c) => {
                    const v = x.porCategoria[c.id];
                    if (v <= 0) return null;
                    const topo = y(base + v);
                    const altura = y(base) - topo;
                    base += v;
                    return (
                      <m.rect
                        key={c.id}
                        x={cx - barra / 2}
                        y={topo}
                        width={barra}
                        height={Math.max(0, altura)}
                        fill={c.cor}
                        style={{ transformOrigin: `${cx}px ${A - M.base}px` }}
                        initial={reduzido ? false : { scaleY: 0 }}
                        animate={{ scaleY: 1 }}
                        transition={{ duration: 0.28, ease: EASE_OUT, delay: i * 0.03 }}
                      />
                    );
                  })}
                  {x.atual && x.projecao > 0 && (
                    <rect
                      x={cx - barra / 2}
                      y={y(x.total + x.projecao)}
                      width={barra}
                      height={Math.max(0, y(x.total) - y(x.total + x.projecao))}
                      fill="none"
                      stroke="var(--grafico-secundaria)"
                      strokeDasharray="4 3"
                      vectorEffect="non-scaling-stroke"
                      data-testid="projecao-mes"
                    />
                  )}
                  <text
                    x={cx}
                    y={A - 8}
                    textAnchor="middle"
                    className={`text-[11px] ${x.atual ? "fill-[var(--text-primary)] font-semibold" : "fill-[var(--text-secondary)]"}`}
                  >
                    {curto(x.mes)}
                  </text>
                </g>
              );
            })}
          </svg>
          {foco !== null && meses[foco] && (
            <div
              role="presentation"
              className="pointer-events-none absolute top-0 z-10 min-w-44 -translate-x-1/2 rounded-[12px] border border-line bg-menu px-3 py-2 text-sm shadow-panel"
              style={{ left: `${((M.esquerda + largura * foco + largura / 2) / L) * 100}%` }}
            >
              <p className="font-semibold capitalize">
                {NOMES_MES[Number(meses[foco].mes.slice(5, 7)) - 1]}
              </p>
              {CATEGORIAS.map((c) => (
                <p key={c.id} className="tabular flex justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-pill" style={{ background: c.cor }} />
                    {c.nome}
                  </span>
                  {formatarReais(meses[foco].porCategoria[c.id])}
                </p>
              ))}
              <p className="tabular mt-1 flex justify-between gap-3 border-t border-line pt-1 font-semibold">
                <span>Total</span>
                {formatarReais(meses[foco].total)}
              </p>
              {meses[foco].atual && meses[foco].projecao > 0 && (
                <p className="tabular text-secondary">
                  Previsto até o fim do mês: +{formatarReais(meses[foco].projecao)}
                </p>
              )}
            </div>
          )}
          <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-secondary">
            {CATEGORIAS.map((c) => (
              <span key={c.id} className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-[3px]" style={{ background: c.cor }} />
                {c.nome}
              </span>
            ))}
            {modo === "consumo" && (
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-[3px] border border-dashed border-tinta/50" />
                Previsto no mês
              </span>
            )}
          </figcaption>
        </figure>
        <dl className="grid grid-cols-3 gap-3 md:grid-cols-1 md:content-start">
          <div>
            <dt className="text-sm text-secondary">Gasto no mês</dt>
            <dd className="tabular text-lg font-semibold" data-testid="gasto-mes">
              {formatarReais(resumo.mesAtual)}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-secondary">Variação</dt>
            <dd className="tabular text-base">{variacao}</dd>
          </div>
          <div>
            <dt className="text-sm text-secondary">Custo por aluno por dia letivo</dt>
            <dd className="tabular text-base">
              {resumo.custoPorAluno === null ? "Sem entregas" : formatarReais(resumo.custoPorAluno)}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
