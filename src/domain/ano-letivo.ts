// Ano letivo e contagem de dias letivos. Modulo puro.
// Dia letivo = segunda a sexta dentro do ano letivo, que nao seja feriado nem recesso,
// mais os sabados de reposicao. O calendario (DiaLetivo) e a fonte da verdade.
import { formatarData, somarDias, type DataISO } from "./datas";
import { listarDiasLetivos, textoDiasLetivos, textoFaltaMeta } from "./dias-letivos";
import { ehLetivo, type Calendario } from "./menu-rules";

export const META_PADRAO = 200;

export interface AnoLetivoInfo {
  inicio: DataISO;
  fim: DataISO;
  metaDias: number;
}

/** Dias letivos entre inicio e fim (inclusive), em ordem. */
export function diasLetivosEntre(inicio: DataISO, fim: DataISO, calendario: Calendario): DataISO[] {
  const dias: DataISO[] = [];
  for (let d = inicio; d <= fim; d = somarDias(d, 1)) {
    if (ehLetivo(d, calendario)) dias.push(d);
  }
  return dias;
}

export interface ResumoAnoLetivo {
  meta: number;
  /** Total de dias letivos do ano no calendario atual. */
  planejados: number;
  /** Dias letivos ja passados (antes de hoje). */
  cumpridos: number;
  /** Dias letivos de hoje ate o fim do ano. */
  restantes: number;
  /** Quanto falta para a meta; 0 quando o ano ja tem a meta ou mais. */
  faltamParaMeta: number;
}

/**
 * Contador do ano letivo. "Cumpridos" sao os dias letivos anteriores a hoje; o dia de hoje
 * conta como restante ate virar o dia.
 */
export function resumoAnoLetivo(
  ano: AnoLetivoInfo,
  calendario: Calendario,
  hoje: DataISO,
): ResumoAnoLetivo {
  // Unica fonte do numero: contarDiasLetivos / listarDiasLetivos (dias-letivos.ts).
  const dias = listarDiasLetivos(ano, calendario);
  const cumpridos = dias.filter((d) => d < hoje).length;
  return {
    meta: ano.metaDias,
    planejados: dias.length,
    cumpridos,
    restantes: dias.length - cumpridos,
    faltamParaMeta: Math.max(0, ano.metaDias - dias.length),
  };
}

/** "198 de 200 dias letivos": total do ano letivo no calendario atual. */
export function textoContador(r: Pick<ResumoAnoLetivo, "planejados" | "meta">): string {
  return textoDiasLetivos(r.planejados, r.meta);
}

/** "Faltam 2 dias para a meta de 200."; null quando a meta foi atingida. */
export function avisoMeta(r: Pick<ResumoAnoLetivo, "planejados" | "meta">): string | null {
  return textoFaltaMeta(r.planejados, r.meta);
}

/** Dentro do ano letivo (inclusive). */
export function dentroDoAno(data: DataISO, ano: Pick<AnoLetivoInfo, "inicio" | "fim">): boolean {
  return data >= ano.inicio && data <= ano.fim;
}

/**
 * Data de fim para que o ano tenha `meta` dias letivos a partir de `inicio`, dado o
 * calendario. Usada pelo seed e como sugestao em Configuracoes.
 */
export function fimParaMeta(inicio: DataISO, meta: number, calendario: Calendario): DataISO {
  let contados = 0;
  let d = inicio;
  // Limite de 2 anos corridos: um calendario sem dias letivos nao trava o laco.
  for (let i = 0; i < 731; i++, d = somarDias(d, 1)) {
    if (ehLetivo(d, calendario)) contados += 1;
    if (contados >= meta) return d;
  }
  throw new Error(`Não há ${meta} dias letivos a partir de ${formatarData(inicio)}.`);
}

/**
 * Data de inicio para que `cumpridos` dias letivos ja tenham passado antes de `hoje`.
 * Usada pelo seed para montar um ano letivo de exemplo em andamento.
 */
export function inicioParaCumpridos(
  hoje: DataISO,
  cumpridos: number,
  calendario: Calendario,
): DataISO {
  let contados = 0;
  let d = somarDias(hoje, -1);
  for (let i = 0; i < 731; i++, d = somarDias(d, -1)) {
    if (ehLetivo(d, calendario)) contados += 1;
    if (contados >= cumpridos) return d;
  }
  throw new Error("Calendário sem dias letivos suficientes.");
}

/**
 * Ultimo dia letivo antes de hoje (nao "ontem" no calendario): numa segunda, a sexta.
 * null quando nao ha dia letivo entre `limite` e ontem.
 */
export function ultimoDiaLetivoAntes(
  hoje: DataISO,
  calendario: Calendario,
  limite: DataISO,
): DataISO | null {
  for (let d = somarDias(hoje, -1); d >= limite; d = somarDias(d, -1)) {
    if (ehLetivo(d, calendario)) return d;
  }
  return null;
}
