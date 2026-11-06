"use client";

import { useMovimento } from "@/lib/use-movimento";
import { Check, ChevronDown } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { DUR_FAST, EASE_OUT } from "@/lib/motion";

export interface OpcaoSeletorUI {
  valor: string;
  rotulo: string;
  desabilitado?: boolean;
  /** Motivo exibido quando a opcao esta desabilitada. */
  dica?: string;
}

export interface SeletorProps {
  rotulo: string;
  opcoes: readonly OpcaoSeletorUI[];
  valor: string | null;
  onChange: (valor: string) => void;
  placeholder?: string;
  invalido?: boolean;
  desabilitado?: boolean;
  /** Conteudo do botao; permite animar a troca do item escolhido. */
  renderValor?: (rotulo: string | null) => React.ReactNode;
  className?: string;
  "data-testid"?: string;
}

/**
 * Lista de selecao acessivel (botao + listbox). Opcoes invalidas aparecem
 * desabilitadas com o motivo. O menu cresce a partir do botao.
 */
export function Seletor({
  rotulo,
  opcoes,
  valor,
  onChange,
  placeholder = "Escolher",
  invalido,
  desabilitado,
  renderValor,
  className,
  "data-testid": testId,
}: SeletorProps) {
  const id = useId();
  const t = useMovimento();
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const raiz = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const selecionada = opcoes.find((o) => o.valor === valor) ?? null;

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener("pointerdown", fora);
    lista.current?.focus();
    return () => document.removeEventListener("pointerdown", fora);
  }, [aberto]);

  const abrir = () => {
    const indice = Math.max(
      0,
      opcoes.findIndex((o) => o.valor === valor),
    );
    setAtivo(indice);
    setAberto(true);
  };

  const fechar = (devolverFoco = true) => {
    setAberto(false);
    if (devolverFoco) botao.current?.focus();
  };

  const escolher = (indice: number) => {
    const opcao = opcoes[indice];
    if (!opcao || opcao.desabilitado) return;
    onChange(opcao.valor);
    fechar();
  };

  const aoTeclarLista = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAtivo((i) => Math.min(opcoes.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAtivo((i) => Math.max(0, i - 1));
    } else if (e.key === "Home") {
      e.preventDefault();
      setAtivo(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setAtivo(opcoes.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      escolher(ativo);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      fechar();
    } else if (e.key === "Tab") {
      fechar(false);
    }
  };

  return (
    <div ref={raiz} className={cn("relative", className)}>
      <button
        ref={botao}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-controls={aberto ? `${id}-lista` : undefined}
        aria-label={`${rotulo}: ${selecionada?.rotulo ?? "nenhum"}`}
        disabled={desabilitado}
        data-testid={testId}
        onClick={() => (aberto ? fechar() : abrir())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            abrir();
          }
        }}
        className={cn(
          "pressable focus-ring flex h-10 w-full cursor-pointer items-center justify-between gap-2 overflow-hidden rounded-[12px] border bg-black/25 px-3 text-left text-base",
          "disabled:cursor-not-allowed disabled:opacity-45",
          invalido ? "border-danger/70" : "border-line hover:border-white/25",
          selecionada ? "text-primary" : "text-secondary",
        )}
      >
        <span className="relative min-w-0 flex-1 truncate">
          {renderValor
            ? renderValor(selecionada?.rotulo ?? null)
            : (selecionada?.rotulo ?? placeholder)}
        </span>
        <ChevronDown size={16} strokeWidth={1.5} className="shrink-0 text-secondary" />
      </button>

      <AnimatePresence>
        {aberto && (
          <m.ul
            ref={lista}
            id={`${id}-lista`}
            role="listbox"
            tabIndex={-1}
            aria-label={rotulo}
            aria-activedescendant={`${id}-op-${ativo}`}
            onKeyDown={aoTeclarLista}
            style={{ transformOrigin: "top center" }}
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -4, transition: t({ duration: DUR_FAST }) }}
            transition={t({ duration: 0.18, ease: EASE_OUT })}
            className="absolute inset-x-0 top-[calc(100%+6px)] z-40 max-h-72 min-w-56 overflow-y-auto rounded-[14px] border border-line bg-[#1d1e22]/[0.97] p-1 shadow-panel outline-none"
          >
            {opcoes.map((opcao, i) => {
              const marcada = opcao.valor === valor;
              return (
                <li
                  key={opcao.valor}
                  id={`${id}-op-${i}`}
                  role="option"
                  aria-selected={marcada}
                  aria-disabled={opcao.desabilitado || undefined}
                  onPointerEnter={() => setAtivo(i)}
                  onClick={() => escolher(i)}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-3 rounded-[10px] px-3 py-2",
                    i === ativo && "bg-white/8",
                    opcao.desabilitado && "cursor-not-allowed",
                  )}
                >
                  <span className="min-w-0">
                    <span
                      className={cn(
                        "block truncate text-base",
                        opcao.desabilitado ? "text-white/50" : "text-primary",
                      )}
                    >
                      {opcao.rotulo}
                    </span>
                    {opcao.desabilitado && opcao.dica && (
                      <span className="block text-xs text-secondary">{opcao.dica}</span>
                    )}
                  </span>
                  {marcada && (
                    <Check size={16} strokeWidth={1.5} className="shrink-0 text-primary" />
                  )}
                </li>
              );
            })}
          </m.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
