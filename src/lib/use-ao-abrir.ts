import { useState } from "react";

function estaAberto(alvo: unknown): boolean {
  return alvo !== null && alvo !== undefined && alvo !== false;
}

/**
 * Chama `aoAbrir` quando `alvo` passa a um valor aberto (true, uma data, um id) ou troca
 * de um valor aberto para outro. Roda durante a renderizacao (padrao "ajustar estado
 * quando uma prop muda" do React), entao o formulario ja aparece reiniciado no primeiro
 * quadro, sem efeito e sem remontar o componente.
 */
export function useAoAbrir<T>(alvo: T, aoAbrir: (alvo: NonNullable<T>) => void): void {
  const [anterior, setAnterior] = useState(alvo);
  if (!Object.is(anterior, alvo)) {
    setAnterior(alvo);
    if (estaAberto(alvo)) aoAbrir(alvo as NonNullable<T>);
  }
}

/**
 * Key estavel para remontar um modal a cada abertura: `${prefixo}-${n}`, com `n`
 * incrementado quando `alvo` abre ou troca. Fechar nao muda a key, entao a animacao de
 * saida termina no mesmo componente. O prefixo evita colisao entre irmaos.
 */
export function useChaveDeAbertura(prefixo: string, alvo: unknown): string {
  const [estado, setEstado] = useState({ alvo, n: 0 });
  if (!Object.is(estado.alvo, alvo)) {
    setEstado({ alvo, n: estaAberto(alvo) ? estado.n + 1 : estado.n });
  }
  return `${prefixo}-${estado.n}`;
}
