"use client";

import * as m from "motion/react-m";
import { useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { SPRING_SOFT } from "@/lib/motion";

export interface OpcaoSegmentada<T extends string> {
  valor: T;
  rotulo: string;
  icone?: React.ReactNode;
}

export interface SegmentedProps<T extends string> {
  opcoes: readonly OpcaoSegmentada<T>[];
  valor: T;
  onChange: (valor: T) => void;
  rotulo: string;
  tamanho?: "sm" | "md";
  className?: string;
}

/**
 * Controle segmentado (radiogroup). O indicador desliza com mola ao clicar; trocas
 * pelo teclado nao animam, por serem frequentes.
 */
export function Segmented<T extends string>({
  opcoes,
  valor,
  onChange,
  rotulo,
  tamanho = "md",
  className,
}: SegmentedProps<T>) {
  const grupo = useId();
  const [viaTeclado, setViaTeclado] = useState(false);
  const botoes = useRef<Array<HTMLButtonElement | null>>([]);

  const mover = (delta: number) => {
    const atual = opcoes.findIndex((o) => o.valor === valor);
    const proximo = (atual + delta + opcoes.length) % opcoes.length;
    setViaTeclado(true);
    onChange(opcoes[proximo].valor);
    botoes.current[proximo]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={rotulo}
      // max-w-full + rolagem: com muitas opcoes no celular, o controle rola de lado em vez
      // de alargar a pagina (o que jogava o dock e o avatar para fora da tela).
      className={cn(
        "glass inline-flex w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-pill p-1 [scrollbar-width:none]",
        className,
      )}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
          e.preventDefault();
          mover(1);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
          e.preventDefault();
          mover(-1);
        }
      }}
    >
      {opcoes.map((opcao, i) => {
        const ativo = opcao.valor === valor;
        return (
          <button
            key={opcao.valor}
            ref={(el) => {
              botoes.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={ativo}
            tabIndex={ativo ? 0 : -1}
            onClick={() => {
              setViaTeclado(false);
              onChange(opcao.valor);
            }}
            className={cn(
              "pressable focus-ring relative inline-flex cursor-pointer items-center gap-1.5 rounded-pill font-medium whitespace-nowrap",
              tamanho === "md" ? "h-8 px-3.5 text-base" : "h-7 px-3 text-sm",
              ativo ? "text-sobre-solido" : "text-secondary hover:text-primary",
            )}
          >
            {ativo && (
              <m.span
                layoutId={`segmented-${grupo}`}
                className="absolute inset-0 rounded-pill bg-solido"
                transition={viaTeclado ? { duration: 0 } : SPRING_SOFT}
              />
            )}
            <span className="relative inline-flex items-center gap-1.5">
              {opcao.icone}
              {opcao.rotulo}
            </span>
          </button>
        );
      })}
    </div>
  );
}
