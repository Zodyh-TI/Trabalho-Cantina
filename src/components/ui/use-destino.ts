"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

// Destino otimista da navegacao, compartilhado entre a barra superior e o dock:
// o indicador da aba anda no clique, sem esperar a resposta do servidor.
let destino: string | null = null;
const ouvintes = new Set<() => void>();

export function marcarDestino(href: string | null) {
  destino = href;
  ouvintes.forEach((o) => o());
}

function assinar(o: () => void) {
  ouvintes.add(o);
  return () => ouvintes.delete(o);
}

/** Caminho a destacar: o destino em andamento ou, sem navegacao pendente, a rota atual. */
export function useCaminhoAtivo(): string {
  const pathname = usePathname();
  const pendente = useSyncExternalStore(
    assinar,
    () => destino,
    () => null,
  );
  // Ao chegar a rota nova, o destino otimista deixa de valer.
  useEffect(() => {
    if (destino) marcarDestino(null);
  }, [pathname]);
  return pendente ?? pathname;
}
