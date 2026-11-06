"use client";

import { createContext, useContext, useState } from "react";
import { CabecalhoPainel } from "@/components/ui/GlassPanel";
import { Segmented } from "@/components/ui/Segmented";
import { gravarPreferencia } from "@/lib/cookies";
import type { DiaGrafico } from "@/server/consultas";
import { BarChart } from "../BarChart";

export type Visao = "semana" | "mes";

const Contexto = createContext<{ visao: Visao; setVisao: (v: Visao) => void } | null>(null);

function useVisao() {
  const contexto = useContext(Contexto);
  if (!contexto) throw new Error("useVisao fora de VisaoProvider");
  return contexto;
}

/** Compartilha a visao Semana/Mes entre o controle do cabecalho e o grafico. */
export function VisaoProvider({
  inicial = "semana",
  children,
}: {
  inicial?: Visao;
  children: React.ReactNode;
}) {
  const [visao, setVisao] = useState<Visao>(inicial);
  return <Contexto.Provider value={{ visao, setVisao }}>{children}</Contexto.Provider>;
}

export function SeletorVisao() {
  const { visao, setVisao } = useVisao();
  return (
    <Segmented
      rotulo="Período do gráfico"
      valor={visao}
      onChange={(v) => {
        setVisao(v);
        gravarPreferencia({ visao: v });
      }}
      opcoes={[
        { valor: "semana", rotulo: "Semana" },
        { valor: "mes", rotulo: "Mês" },
      ]}
    />
  );
}

export function GraficoPainel({
  semana,
  mes,
  nomeMes,
}: {
  semana: DiaGrafico[];
  mes: DiaGrafico[];
  nomeMes: string;
}) {
  const { visao } = useVisao();
  const barras = (visao === "semana" ? semana : mes).map((b) => ({
    chave: b.data,
    rotulo: visao === "semana" ? b.rotulo : `Sem. ${b.rotulo}`,
    rotuloCurto: visao === "semana" ? b.rotulo.split(" ")[0] : b.rotulo,
    valor: b.valor,
    maximo: b.maximo,
    legenda: b.legenda,
    atual: b.atual,
  }));

  return (
    <>
      <CabecalhoPainel
        id="titulo-grafico"
        titulo={visao === "semana" ? "Entregas da semana" : `Entregas de ${nomeMes}`}
        legenda={
          visao === "semana"
            ? "Situação de cada dia. Hoje em destaque."
            : "Entregues por semana sobre os dias letivos."
        }
      />
      <BarChart
        key={visao}
        barras={barras}
        descricao={
          visao === "semana"
            ? "Situação das entregas de segunda a sexta"
            : `Entregas realizadas por semana em ${nomeMes}`
        }
      />
    </>
  );
}
