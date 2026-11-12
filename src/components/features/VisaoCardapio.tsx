"use client";

import { useRouter } from "next/navigation";
import { Segmented } from "@/components/ui/Segmented";
import { inicioDaSemana, type DataISO } from "@/domain/datas";

/** Controle segmentado Mes / Semana do Cardapio (mantem o mes ou a semana em foco). */
export function VisaoCardapio({
  visao,
  mes,
  semana,
}: {
  visao: "mes" | "semana";
  mes?: string;
  semana?: DataISO;
}) {
  const router = useRouter();
  return (
    <Segmented
      rotulo="Visão do cardápio"
      valor={visao}
      onChange={(v) => {
        if (v === "mes") {
          router.push(`/cardapio?visao=mes&mes=${(semana ?? `${mes}-01`).slice(0, 7)}`);
        } else {
          const base = semana ?? `${mes}-01`;
          router.push(`/cardapio?visao=semana&semana=${inicioDaSemana(base)}`);
        }
      }}
      opcoes={[
        { valor: "mes", rotulo: "Mês" },
        { valor: "semana", rotulo: "Semana" },
      ]}
    />
  );
}
