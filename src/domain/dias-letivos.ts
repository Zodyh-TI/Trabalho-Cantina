// Contagem de dias letivos do ano. Modulo puro e unica fonte desse numero no sistema
// (Calendario, Painel, avisos de meta). Nada e gravado no banco: o numero e sempre
// recalculado a partir do calendario.
import { ehFimDeSemana, somarDias, type DataISO } from "./datas";
import type { Calendario } from "./menu-rules";

export interface PeriodoLetivo {
  inicio: DataISO;
  fim: DataISO;
}

/**
 * Um dia do calendario e letivo quando:
 * 1. e de segunda a sexta e nao esta marcado como FERIADO, NAO_PREVISTO ou RECESSO
 *    (no calendario do dominio, esses tres aparecem como `false`); ou
 * 2. esta marcado como REPOSICAO (no dominio, "LANCHE" ou "BISCOITO"), em qualquer dia
 *    da semana, inclusive sabado.
 */
export function ehDiaLetivo(data: DataISO, calendario: Calendario): boolean {
  const registro = calendario[data];
  if (typeof registro === "string") return true;
  if (ehFimDeSemana(data)) return false;
  return registro !== false;
}

/** Dias letivos do ano letivo (inicio e fim inclusive), em ordem. */
export function listarDiasLetivos(anoLetivo: PeriodoLetivo, calendario: Calendario): DataISO[] {
  const dias: DataISO[] = [];
  for (let d = anoLetivo.inicio; d <= anoLetivo.fim; d = somarDias(d, 1)) {
    if (ehDiaLetivo(d, calendario)) dias.push(d);
  }
  return dias;
}

/** Quantidade de dias letivos do ano letivo. Dia fora do ano letivo nunca conta. */
export function contarDiasLetivos(anoLetivo: PeriodoLetivo, calendario: Calendario): number {
  return listarDiasLetivos(anoLetivo, calendario).length;
}

/** "198 de 200 dias letivos" */
export function textoDiasLetivos(total: number, meta: number): string {
  return `${total} de ${meta} dias letivos`;
}

/** "Faltam 2 dias para a meta de 200." ou null quando a meta foi atingida. */
export function textoFaltaMeta(total: number, meta: number): string | null {
  const faltam = meta - total;
  if (faltam <= 0) return null;
  return faltam === 1
    ? `Falta 1 dia para a meta de ${meta}.`
    : `Faltam ${faltam} dias para a meta de ${meta}.`;
}
