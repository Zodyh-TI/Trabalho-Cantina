"use client";

import { Eye, EyeOff } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { forwardRef, useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  rotulo: string;
  dica?: string;
  erro?: string | null;
  /** Mude este valor para disparar a tremida de erro outra vez. */
  tremer?: number;
}

/** Campo de texto com rotulo, dica, erro e botao de mostrar/ocultar para senhas. */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { rotulo, dica, erro, tremer = 0, type = "text", className, id, ...props },
  ref,
) {
  const gerado = useId();
  const campoId = id ?? gerado;
  const [mostrar, setMostrar] = useState(false);
  const moldura = useRef<HTMLDivElement>(null);
  const reduzido = useReducedMotion();

  // Tremida horizontal curta (6px, 3 ciclos, 240ms), uma vez por erro.
  useEffect(() => {
    if (tremer === 0 || reduzido || !moldura.current?.animate) return;
    moldura.current.animate(
      [0, -6, 6, -6, 6, -6, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 240, easing: "cubic-bezier(0.77, 0, 0.175, 1)" },
    );
  }, [tremer, reduzido]);
  const ehSenha = type === "password";
  const descricao = erro ? `${campoId}-erro` : dica ? `${campoId}-dica` : undefined;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={campoId} className="text-sm text-secondary">
        {rotulo}
      </label>
      <div
        ref={moldura}
        className={cn(
          "focus-ring flex h-10 items-center rounded-[12px] bg-black/25 transition-colors duration-[120ms]",
          "border",
          erro ? "border-danger/70" : "border-line hover:border-white/25",
        )}
      >
        <input
          ref={ref}
          id={campoId}
          type={ehSenha && mostrar ? "text" : type}
          aria-invalid={erro ? true : undefined}
          aria-describedby={descricao}
          className={cn(
            "h-full min-w-0 flex-1 bg-transparent px-3 text-base text-primary outline-none placeholder:text-white/40",
            "read-only:text-secondary disabled:cursor-not-allowed",
          )}
          {...props}
        />
        {ehSenha && (
          <button
            type="button"
            onClick={() => setMostrar((v) => !v)}
            aria-label={mostrar ? "Ocultar senha" : "Mostrar senha"}
            aria-pressed={mostrar}
            className="pressable focus-ring mr-1 inline-flex size-8 cursor-pointer items-center justify-center rounded-pill text-secondary hover:bg-glass hover:text-primary"
          >
            {mostrar ? <EyeOff size={16} strokeWidth={1.5} /> : <Eye size={16} strokeWidth={1.5} />}
          </button>
        )}
      </div>
      {erro ? (
        <p id={`${campoId}-erro`} role="alert" className="text-sm text-danger-text">
          {erro}
        </p>
      ) : dica ? (
        <p id={`${campoId}-dica`} className="text-xs text-secondary">
          {dica}
        </p>
      ) : null}
    </div>
  );
});
