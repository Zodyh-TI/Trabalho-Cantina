"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AvisoSemEstoque } from "@/components/features/estoque/AvisoSemEstoque";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { alterarStatusAcao } from "@/server/actions/negocio";

/** Botao do card "Entrega de hoje". */
export function MarcarEntregue({ data }: { data: string }) {
  const router = useRouter();
  const { avisar } = useToast();
  const [pendente, iniciar] = useTransition();
  const [semEstoque, setSemEstoque] = useState<string | null>(null);
  return (
    <>
      <Button
        tamanho="sm"
        variante="primario"
        carregando={pendente}
        onClick={() =>
          iniciar(async () => {
            const r = await alterarStatusAcao({ data, status: "ENTREGUE" });
            if (r.ok) {
              avisar("Entrega de hoje marcada como entregue.", "sucesso");
              router.refresh();
            } else if ("faltaEstoque" in r && r.faltaEstoque) setSemEstoque(r.erro);
            else avisar(r.erro, "erro");
          })
        }
      >
        Marcar como entregue
      </Button>
      <AvisoSemEstoque erro={semEstoque} onFechar={() => setSemEstoque(null)} />
    </>
  );
}
