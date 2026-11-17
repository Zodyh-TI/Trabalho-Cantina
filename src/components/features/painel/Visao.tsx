"use client";

import { createContext, useContext, useState } from "react";
import { Segmented } from "@/components/ui/Segmented";
import { gravarPreferencia } from "@/lib/cookies";

export type Visao = "semana" | "mes";

const Contexto = createContext<{ visao: Visao; setVisao: (v: Visao) => void } | null>(null);

function useVisao() {
  const contexto = useContext(Contexto);
  if (!contexto) throw new Error("useVisao fora de VisaoProvider");
  return contexto;
}

/** Compartilha a visao Semana/Mes entre o controle do cabecalho e as proximas entregas. */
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

/** Mostra o conteudo so na visao escolhida (Semana ou Mes). */
export function NaVisao({ visao, children }: { visao: Visao; children: React.ReactNode }) {
  const atual = useVisao().visao;
  return atual === visao ? <>{children}</> : null;
}
