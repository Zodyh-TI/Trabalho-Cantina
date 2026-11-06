"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";

export interface SwitchProps {
  marcado: boolean;
  onChange: (marcado: boolean) => void;
  rotulo: string;
  descricao?: string;
  desabilitado?: boolean;
  name?: string;
}

/** Interruptor acessivel (role="switch") com rotulo e descricao. */
export function Switch({ marcado, onChange, rotulo, descricao, desabilitado, name }: SwitchProps) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-6">
      <div className="min-w-0">
        <label htmlFor={id} className="text-base text-primary">
          {rotulo}
        </label>
        {descricao && <p className="mt-0.5 text-sm text-secondary">{descricao}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        name={name}
        aria-checked={marcado}
        disabled={desabilitado}
        onClick={() => onChange(!marcado)}
        className={cn(
          "pressable focus-ring relative inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-pill border border-line",
          "disabled:cursor-not-allowed disabled:opacity-45",
          marcado ? "bg-accent" : "bg-white/10",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "absolute left-0.5 size-[18px] rounded-pill bg-white shadow transition-transform duration-200 ease-out motion-reduce:transition-none",
            marcado ? "translate-x-4" : "translate-x-0",
          )}
        />
      </button>
    </div>
  );
}
