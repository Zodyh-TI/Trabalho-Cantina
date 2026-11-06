"use client";

import { useMovimento } from "@/lib/use-movimento";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { EASE_OUT } from "@/lib/motion";

type Tom = "info" | "sucesso" | "erro";

interface Aviso {
  id: number;
  mensagem: string;
  tom: Tom;
}

interface ContextoToast {
  avisar: (mensagem: string, tom?: Tom) => void;
}

const Contexto = createContext<ContextoToast | null>(null);
const DURACAO_MS = 4000;
const MAX_VISIVEIS = 3;

export function useToast(): ContextoToast {
  const contexto = useContext(Contexto);
  if (!contexto) throw new Error("useToast fora de ToastProvider");
  return contexto;
}

const ICONES: Record<Tom, React.ReactNode> = {
  info: <Info size={16} strokeWidth={1.5} className="text-secondary" />,
  sucesso: <CircleCheck size={16} strokeWidth={1.5} className="text-success-text" />,
  erro: <CircleAlert size={16} strokeWidth={1.5} className="text-danger-text" />,
};

/**
 * Avisos que entram de baixo (250ms) e empilham: cada aviso mais antigo fica
 * 8px acima e com escala 0.95.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const t = useMovimento();
  const proximoId = useRef(1);

  const remover = useCallback((id: number) => {
    setAvisos((lista) => lista.filter((a) => a.id !== id));
  }, []);

  const avisar = useCallback(
    (mensagem: string, tom: Tom = "info") => {
      const id = proximoId.current++;
      setAvisos((lista) => [...lista, { id, mensagem, tom }].slice(-MAX_VISIVEIS));
      window.setTimeout(() => remover(id), DURACAO_MS);
    },
    [remover],
  );

  const valor = useMemo(() => ({ avisar }), [avisar]);

  return (
    <Contexto.Provider value={valor}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4 md:bottom-6"
      >
        <div className="relative w-full max-w-sm">
          <AnimatePresence initial={false}>
            {avisos.map((aviso, i) => {
              const profundidade = avisos.length - 1 - i;
              return (
                <m.div
                  key={aviso.id}
                  layout
                  className={cn(
                    "glass pointer-events-auto absolute inset-x-0 bottom-0 flex items-center gap-3 rounded-card py-3 pr-2 pl-4",
                  )}
                  style={{ zIndex: 10 - profundidade, transformOrigin: "bottom center" }}
                  initial={{ opacity: 0, y: 16, scale: 0.96 }}
                  animate={{
                    opacity: profundidade > 1 ? 0.6 : 1,
                    y: -8 * profundidade,
                    scale: 1 - 0.05 * profundidade,
                  }}
                  exit={{ opacity: 0, y: 8, scale: 0.96, transition: t({ duration: 0.15 }) }}
                  transition={t({ duration: 0.25, ease: EASE_OUT })}
                >
                  {ICONES[aviso.tom]}
                  <p className="min-w-0 flex-1 text-base text-primary">{aviso.mensagem}</p>
                  <button
                    type="button"
                    onClick={() => remover(aviso.id)}
                    aria-label="Fechar aviso"
                    className="pressable focus-ring inline-flex size-7 cursor-pointer items-center justify-center rounded-pill text-secondary hover:bg-glass hover:text-primary"
                  >
                    <X size={14} strokeWidth={1.5} />
                  </button>
                </m.div>
              );
            })}
          </AnimatePresence>
        </div>
      </div>
    </Contexto.Provider>
  );
}
