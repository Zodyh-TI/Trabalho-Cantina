// Duracoes e curvas de animacao. Nenhuma animacao de interface passa de 300ms,
// exceto a entrada do login (DUR_LOGIN).

export const DUR_FAST = 0.12;
export const DUR_BASE = 0.2;
export const DUR_SLOW = 0.28;
export const DUR_LOGIN = 0.6;
/** Teto de fade quando prefers-reduced-motion esta ligado. */
export const DUR_REDUZIDO = 0.15;

/** Entrada e saida de elementos. */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
/** Movimento de elementos que ja estao na tela. */
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;

/** Mola discreta, sem efeito borracha. */
export const SPRING_SOFT = { type: "spring", duration: 0.25, bounce: 0.12 } as const;

/** Entrada padrao: nunca nasce de scale(0). */
export const ENTRADA = { opacity: 0, scale: 0.96 } as const;
export const VISIVEL = { opacity: 1, scale: 1 } as const;

/** Transicao de fade que respeita movimento reduzido. */
export function fade(reduzido: boolean | null, duracao = DUR_BASE) {
  return { duration: reduzido ? Math.min(duracao, DUR_REDUZIDO) : duracao, ease: EASE_OUT };
}
