// Duracoes e curvas de animacao. Microinteracoes ficam ate 300ms. Excecoes:
// entrada do login (DUR_LOGIN), tela de carregamento apos o login (DUR_SPLASH) e a
// transicao de fluxo entre abas (DUR_FLUXO, 2s, pedida explicitamente).

export const DUR_FAST = 0.12;
export const DUR_BASE = 0.2;
export const DUR_SLOW = 0.28;
export const DUR_LOGIN = 0.6;
/** Tela de carregamento curta entre o login e o painel. */
export const DUR_SPLASH = 1.1;
/** Transicao de fluxo entre abas (troca de pagina). Espelhada em --dur-fluxo no CSS. */
export const DUR_FLUXO = 2;
/** Teto de fade quando prefers-reduced-motion esta ligado. */
export const DUR_REDUZIDO = 0.15;

/** Entrada e saida de elementos. */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
/** Movimento de elementos que ja estao na tela. */
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;

/** Mola discreta, sem efeito borracha. */
export const SPRING_SOFT = { type: "spring", duration: 0.25, bounce: 0.12 } as const;
/** Mola dos indicadores de aba: um pouco mais longa para acompanhar o fluxo da pagina. */
export const SPRING_INDICADOR = { type: "spring", duration: 0.5, bounce: 0.15 } as const;

/** Entrada padrao: nunca nasce de scale(0). */
export const ENTRADA = { opacity: 0, scale: 0.96 } as const;
export const VISIVEL = { opacity: 1, scale: 1 } as const;

/** Transicao de fade que respeita movimento reduzido. */
export function fade(reduzido: boolean | null, duracao = DUR_BASE) {
  return { duration: reduzido ? Math.min(duracao, DUR_REDUZIDO) : duracao, ease: EASE_OUT };
}
