"use client";

import { useMovimento } from "@/lib/use-movimento";
import { X } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { DUR_BASE, EASE_OUT } from "@/lib/motion";
import { IconButton } from "./Button";
import { LiquidGlass } from "./LiquidGlass";

export interface ModalProps {
  aberto: boolean;
  onFechar: () => void;
  titulo: string;
  descricao?: string;
  children: React.ReactNode;
  rodape?: React.ReactNode;
  largura?: "sm" | "md";
}

const SELETOR_FOCAVEL =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal de vidro. Abre em 200ms (scale 0.96 -> 1 + opacidade), fecha em 150ms.
 * Esc fecha, o foco fica preso dentro e volta ao gatilho ao fechar.
 */
export function Modal({
  aberto,
  onFechar,
  titulo,
  descricao,
  children,
  rodape,
  largura = "sm",
}: ModalProps) {
  const tituloId = useId();
  const t = useMovimento();
  const descricaoId = useId();
  const painel = useRef<HTMLDivElement>(null);
  const gatilho = useRef<Element | null>(null);

  useEffect(() => {
    if (!aberto) return;
    gatilho.current = document.activeElement;
    const primeiro = painel.current?.querySelector<HTMLElement>(
      "[data-autofocus]," + SELETOR_FOCAVEL,
    );
    primeiro?.focus();
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = anterior;
      (gatilho.current as HTMLElement | null)?.focus?.();
    };
  }, [aberto]);

  const aoTeclar = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onFechar();
      return;
    }
    if (e.key !== "Tab" || !painel.current) return;
    const focaveis = [...painel.current.querySelectorAll<HTMLElement>(SELETOR_FOCAVEL)];
    if (focaveis.length === 0) return;
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    if (e.shiftKey && document.activeElement === primeiro) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primeiro.focus();
    }
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {aberto && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
          <m.div
            aria-hidden
            className="absolute inset-0 bg-veu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: t({ duration: DUR_BASE, ease: EASE_OUT }) }}
            exit={{ opacity: 0, transition: t({ duration: 0.15, ease: EASE_OUT }) }}
            onClick={onFechar}
          />
          <m.div
            ref={painel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={tituloId}
            aria-describedby={descricao ? descricaoId : undefined}
            onKeyDown={aoTeclar}
            className={cn("relative w-full", largura === "sm" ? "max-w-md" : "max-w-xl")}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{
              opacity: 1,
              scale: 1,
              transition: t({ duration: DUR_BASE, ease: EASE_OUT }),
            }}
            exit={{ opacity: 0, scale: 0.96, transition: t({ duration: 0.15, ease: EASE_OUT }) }}
          >
            <LiquidGlass
              variant="regular"
              className="flex max-h-[85dvh] w-full flex-col rounded-panel"
            >
              <div className="flex items-start justify-between gap-4 p-6 pb-4">
                <div>
                  <h2 id={tituloId} className="text-lg text-primary">
                    {titulo}
                  </h2>
                  {descricao && (
                    <p id={descricaoId} className="mt-1 text-sm text-secondary">
                      {descricao}
                    </p>
                  )}
                </div>
                <IconButton rotulo="Fechar" tamanho="sm" onClick={onFechar}>
                  <X size={16} strokeWidth={1.5} />
                </IconButton>
              </div>
              <div className="min-h-0 overflow-y-auto px-6 pb-6">{children}</div>
              {rodape && (
                <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">
                  {rodape}
                </div>
              )}
            </LiquidGlass>
          </m.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
