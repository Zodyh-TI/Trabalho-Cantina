"use client";

import { LiquidGlass, useSuporteRefracao } from "@/components/ui/LiquidGlass";

/**
 * Comparacao lado a lado sobre listras e sobre a foto: vidro antigo (so desfoque),
 * LiquidGlass com refracao e o fallback (sem refracao). No Chrome as listras entortam
 * nas bordas do LiquidGlass; no Safari e no Firefox o centro fica nitido.
 */
export function ComparacaoVidro() {
  const refrata = useSuporteRefracao();
  const amostras = [
    { titulo: "Vidro antigo", legenda: "Só desfoque de 20px", tipo: "antigo" },
    {
      titulo: "LiquidGlass",
      legenda: refrata ? "Refração ativa" : "Sem suporte: fallback",
      tipo: "lg",
    },
    { titulo: "Fallback", legenda: "Centro limpo, sem refração", tipo: "fallback" },
  ] as const;

  return (
    <section aria-labelledby="titulo-vidro" className="flex flex-col gap-3">
      <h2 id="titulo-vidro" className="text-lg">
        Liquid Glass
      </h2>
      {(["listras", "foto"] as const).map((fundo) => (
        <div
          key={fundo}
          data-testid={`vidro-${fundo}`}
          className="grid grid-cols-1 gap-6 rounded-panel p-6 sm:grid-cols-3"
          style={
            fundo === "listras"
              ? {
                  background: "repeating-linear-gradient(90deg, #111216 0 14px, #f4f5f7 14px 28px)",
                }
              : {
                  backgroundImage: "url(/bg/refeitorio.webp)",
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }
          }
        >
          {amostras.map((a) =>
            a.tipo === "antigo" ? (
              <div
                key={a.tipo}
                className="glass flex h-32 flex-col justify-end rounded-panel p-4"
                // Estilo da v1, so para comparacao.
                style={{ backdropFilter: "blur(20px) saturate(170%)" }}
              >
                <Rotulo titulo={a.titulo} legenda={a.legenda} />
              </div>
            ) : (
              <LiquidGlass
                key={a.tipo}
                variant="regular"
                interactive
                refraction={a.tipo === "lg"}
                data-refracao={a.tipo === "lg" && refrata ? "sim" : "nao"}
                className="flex h-32 flex-col justify-end rounded-panel p-4"
              >
                <Rotulo titulo={a.titulo} legenda={a.legenda} />
              </LiquidGlass>
            ),
          )}
        </div>
      ))}
    </section>
  );
}

function Rotulo({ titulo, legenda }: { titulo: string; legenda: string }) {
  return (
    <span className="rounded-[10px] bg-menu px-2.5 py-1.5 text-sm">
      <span className="block font-semibold text-primary">{titulo}</span>
      <span className="block text-secondary">{legenda}</span>
    </span>
  );
}
