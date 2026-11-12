"use client";

import { createContext, useContext, useState } from "react";
import { CabecalhoPainel } from "@/components/ui/GlassPanel";
import { Segmented } from "@/components/ui/Segmented";
import { gravarPreferencia } from "@/lib/cookies";
import type { DiaGrafico } from "@/server/consultas";
import { LineChart } from "../LineChart";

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
      rotulo="Período das próximas entregas"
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
  const pontos = visao === "semana" ? semana : mes;
  const destaque = pontos.findIndex((p) => p.atual);

  return (
    <>
      <CabecalhoPainel
        id="titulo-grafico"
        titulo={visao === "semana" ? "Entregas da semana" : `Entregas de ${nomeMes}`}
        legenda={
          visao === "semana"
            ? "Entregas realizadas, acumuladas, contra os dias letivos. Hoje em destaque."
            : "Entregas realizadas por semana contra os dias letivos de cada semana."
        }
      />
      <LineChart
        key={visao}
        rotulos={pontos.map((p) => (visao === "semana" ? p.rotulo : `Sem. ${p.rotulo}`))}
        rotulosCurtos={pontos.map((p) => (visao === "semana" ? p.rotulo.split(" ")[0] : p.rotulo))}
        legendas={pontos.map((p) => p.legenda)}
        destaque={destaque >= 0 ? destaque : undefined}
        minimoTeto={5}
        inteiros
        formatar={(v) => String(Math.round(v))}
        series={[
          { nome: "Entregues", tom: "principal", valores: pontos.map((p) => p.valor) },
          { nome: "Dias letivos", tom: "referencia", valores: pontos.map((p) => p.maximo) },
        ]}
        descricao={
          visao === "semana"
            ? "Entregas realizadas acumuladas de segunda a sexta, contra os dias letivos"
            : `Entregas realizadas por semana em ${nomeMes}, contra os dias letivos`
        }
      />
    </>
  );
}

/** Mostra o conteudo so na visao escolhida (Semana ou Mes). */
export function NaVisao({ visao, children }: { visao: Visao; children: React.ReactNode }) {
  const atual = useVisao().visao;
  return atual === visao ? <>{children}</> : null;
}
