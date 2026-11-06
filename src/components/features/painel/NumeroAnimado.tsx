"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

/** Numero que conta de 0 ate o valor (600ms), escrevendo direto no DOM a cada quadro. */
export function NumeroAnimado({ valor, atraso = 0 }: { valor: number; atraso?: number }) {
  const reduzido = useReducedMotion();
  const alvo = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = alvo.current;
    if (!el || reduzido) return;
    let quadro = 0;
    const inicio = performance.now() + atraso * 1000;
    const curva = (t: number) => 1 - Math.pow(1 - t, 3);
    const passo = (agora: number) => {
      const t = Math.min(1, Math.max(0, (agora - inicio) / 600));
      el.textContent = String(Math.round(curva(t) * valor));
      if (t < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => {
      cancelAnimationFrame(quadro);
      el.textContent = String(valor);
    };
  }, [valor, atraso, reduzido]);

  // O servidor entrega o valor final: sem JavaScript o numero continua correto.
  return (
    // Caixa de largura fixa: a troca de digitos nao reflui o card.
    <span
      ref={alvo}
      className="tabular inline-block text-right [contain:layout_paint]"
      style={{ minWidth: `${String(valor).length}ch` }}
    >
      {valor}
    </span>
  );
}
