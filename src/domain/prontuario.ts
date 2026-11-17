// Prontuario do aluno na avaliacao publica. Modulo puro (sem segredo nem banco).
// O prontuario e dado pessoal (alunos menores, LGPD): aqui so se normaliza, valida e
// mascara; o hash e a cifra ficam em `src/lib/prontuario-cripto.ts`.

/** Formato do IFSP: 2 letras do campus seguidas de 7 digitos (ex.: CJ3012345). */
export const PADRAO_PRONTUARIO = "^[A-Z]{2}[0-9]{7}$";
export const EXEMPLO_PRONTUARIO = "CJ3012345";
export const ERRO_PRONTUARIO = `Prontuário inválido. Use o formato ${EXEMPLO_PRONTUARIO}.`;
/** Maior prontuario aceito antes de aplicar a expressao (limita o custo da regex). */
const TAMANHO_MAXIMO = 20;

/** Maiusculas, sem espacos e sem hifens: " cj 301-2345 " -> "CJ3012345". */
export function normalizarProntuario(valor: string): string {
  return valor.toUpperCase().replace(/[\s-]+/g, "");
}

/** A expressao de Configuracoes compila e tem tamanho razoavel? */
export function padraoValido(padrao: string): boolean {
  if (padrao.length === 0 || padrao.length > 200) return false;
  try {
    new RegExp(padrao);
    return true;
  } catch {
    return false;
  }
}

/**
 * Normaliza e confere o formato. Devolve o prontuario normalizado ou null. Com uma
 * expressao invalida em Configuracoes, usa o padrao do IFSP.
 */
export function validarProntuario(
  valor: string,
  padrao: string = PADRAO_PRONTUARIO,
): string | null {
  const normalizado = normalizarProntuario(valor);
  if (normalizado.length === 0 || normalizado.length > TAMANHO_MAXIMO) return null;
  const expressao = new RegExp(padraoValido(padrao) ? padrao : PADRAO_PRONTUARIO);
  return expressao.test(normalizado) ? normalizado : null;
}

/** Para o operador e o PDF: "CJ3012345" -> "CJ30•••45". */
export function mascararProntuario(prontuario: string): string {
  if (prontuario.length <= 6) return `${prontuario.slice(0, 1)}•••`;
  return `${prontuario.slice(0, 4)}•••${prontuario.slice(-2)}`;
}

/**
 * Le um CSV de uma coluna com prontuarios. Ignora linhas vazias, aspas, cabecalho e o
 * que estiver depois da primeira virgula ou ponto e virgula. Devolve os prontuarios
 * validos (sem repeticao) e quantas linhas foram recusadas.
 */
export function lerListaProntuarios(
  csv: string,
  padrao: string = PADRAO_PRONTUARIO,
): { validos: string[]; recusadas: number } {
  const validos = new Set<string>();
  let recusadas = 0;
  const linhas = csv.replace(/^﻿/, "").split(/\r?\n/);
  for (const [i, linha] of linhas.entries()) {
    const campo = linha.split(/[;,]/)[0]?.trim().replace(/^"|"$/g, "") ?? "";
    if (campo === "") continue;
    const valido = validarProntuario(campo, padrao);
    if (valido) validos.add(valido);
    // Primeira linha que nao e prontuario: cabecalho ("prontuario"), nao conta como erro.
    else if (i > 0 || /\d/.test(campo)) recusadas += 1;
  }
  return { validos: [...validos], recusadas };
}
