"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { alterarStatusAcao } from "@/server/actions/negocio";

/** Botao do card "Entrega de hoje". */
export function MarcarEntregue({ data }: { data: string }) {
  const router = useRouter();
  const { avisar } = useToast();
  const [pendente, iniciar] = useTransition();
  return (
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
          } else avisar(r.erro, "erro");
        })
      }
    >
      Marcar como entregue
    </Button>
  );
}
