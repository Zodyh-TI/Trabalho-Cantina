"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

/**
 * Numero que conta ate o valor (600ms), escrevendo direto no DOM a cada quadro. Na
 * primeira exibicao conta a partir de 0; quando o valor muda (ex.: 197 -> 198 no contador
 * de dias letivos), conta a partir do valor anterior.
 */
export type FormatoNumero = "inteiro" | "reais" | "sinal";

const INTEIRO = new Intl.NumberFormat("pt-BR");
const REAIS = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** Texto do numero: inteiro com milhar, reais (valor em centavos) ou inteiro com sinal. */
export function formatarNumeroAnimado(valor: number, formato: FormatoNumero): string {
  if (formato === "reais") return REAIS.format(valor / 100);
  const texto = INTEIRO.format(Math.abs(valor));
  if (formato === "sinal") return valor > 0 ? `+${texto}` : valor < 0 ? `−${texto}` : "0";
  return valor < 0 ? `−${texto}` : texto;
}

export function NumeroAnimado({
  valor,
  atraso = 0,
  formato = "inteiro",
}: {
  valor: number;
  atraso?: number;
  formato?: FormatoNumero;
}) {
  const reduzido = useReducedMotion();
  const alvo = useRef<HTMLSpanElement>(null);
  const anterior = useRef(0);

  useEffect(() => {
    const el = alvo.current;
    const de = anterior.current;
    anterior.current = valor;
    if (!el || reduzido || de === valor) return;
    let quadro = 0;
    // Mudanca de valor (nao a primeira contagem): sem o atraso da cascata de entrada.
    const inicio = performance.now() + (de === 0 ? atraso * 1000 : 0);
    const curva = (t: number) => 1 - Math.pow(1 - t, 3);
    const passo = (agora: number) => {
      const t = Math.min(1, Math.max(0, (agora - inicio) / 600));
      el.textContent = formatarNumeroAnimado(Math.round(de + curva(t) * (valor - de)), formato);
      if (t < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => {
      cancelAnimationFrame(quadro);
      el.textContent = formatarNumeroAnimado(valor, formato);
    };
  }, [valor, atraso, reduzido, formato]);

  // O servidor entrega o valor final: sem JavaScript o numero continua correto.
  const texto = formatarNumeroAnimado(valor, formato);
  return (
    // Caixa de largura fixa: a troca de digitos nao reflui o card.
    <span
      ref={alvo}
      className="tabular inline-block text-right align-baseline"
      style={{ minWidth: `${texto.length}ch` }}
    >
      {texto}
    </span>
  );
}
