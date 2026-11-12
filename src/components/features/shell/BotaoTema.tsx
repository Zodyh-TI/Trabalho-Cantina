"use client";

import { Moon, Sun } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { IconButton } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { aplicarTema, temaResolvido } from "@/lib/tema";
import { definirTemaAcao } from "@/server/actions/negocio";

function assinar(aviso: () => void) {
  const consulta = window.matchMedia("(prefers-color-scheme: light)");
  const observador = new MutationObserver(aviso);
  observador.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  consulta.addEventListener("change", aviso);
  return () => {
    observador.disconnect();
    consulta.removeEventListener("change", aviso);
  };
}

/** Botao redondo da barra: alterna rapido entre claro e escuro. A escolha completa fica em Configuracoes. */
export function BotaoTema() {
  const atual = useSyncExternalStore(assinar, temaResolvido, () => "ESCURO" as const);
  const { avisar } = useToast();
  const [salvando, setSalvando] = useState(false);
  const proximo = atual === "CLARO" ? "ESCURO" : "CLARO";

  const alternar = async () => {
    if (salvando) return;
    setSalvando(true);
    aplicarTema(proximo);
    const r = await definirTemaAcao({ tema: proximo }).catch(() => ({ ok: false }));
    setSalvando(false);
    if (!r.ok) avisar("Não foi possível salvar o tema. Ele vale só nesta tela.", "erro");
  };

  return (
    <IconButton
      rotulo={proximo === "CLARO" ? "Usar tema claro" : "Usar tema escuro"}
      onClick={alternar}
      aria-busy={salvando}
    >
      {atual === "CLARO" ? (
        <Moon size={16} strokeWidth={1.5} />
      ) : (
        <Sun size={16} strokeWidth={1.5} />
      )}
    </IconButton>
  );
}
