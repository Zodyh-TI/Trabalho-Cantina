// Regras puras de estoque: baixa FEFO, estado de validade e moeda.
// Roda no cliente (formularios) e no servidor (servico, seed e projecao).
import { somarDias, type DataISO } from "./datas";

export interface LoteSaldo {
  id: string;
  validade: DataISO;
  /** Saldo atual do lote (soma das movimentacoes). */
  saldo: number;
  custoUnitarioCentavos: number;
  codigoLote?: string | null;
}

export interface ParteBaixa {
  loteId: string;
  quantidade: number;
  custoUnitarioCentavos: number;
}

export type ResultadoBaixa =
  | { ok: true; partes: ParteBaixa[]; custoCentavos: number }
  | { ok: false; disponivel: number; necessario: number };

/** Lote vencido: validade anterior a data. Um lote que vence hoje ainda pode ser usado hoje. */
export function loteVencido(validade: DataISO, data: DataISO): boolean {
  return validade < data;
}

/** Lotes utilizaveis na data, na ordem FEFO (vence primeiro, sai primeiro). */
export function lotesFefo<T extends LoteSaldo>(lotes: readonly T[], data: DataISO): T[] {
  return lotes
    .filter((l) => l.saldo > 0 && !loteVencido(l.validade, data))
    .sort((a, b) => a.validade.localeCompare(b.validade) || a.id.localeCompare(b.id));
}

/**
 * Planeja a saida de `quantidade` unidades na data, em ordem FEFO. Lotes vencidos nunca
 * sao usados. Se o saldo utilizavel nao basta, nada e baixado e o resultado diz quanto ha.
 */
export function planejarBaixa(
  lotes: readonly LoteSaldo[],
  quantidade: number,
  data: DataISO,
): ResultadoBaixa {
  const usaveis = lotesFefo(lotes, data);
  const disponivel = usaveis.reduce((s, l) => s + l.saldo, 0);
  if (quantidade > disponivel) return { ok: false, disponivel, necessario: quantidade };

  const partes: ParteBaixa[] = [];
  let falta = quantidade;
  for (const lote of usaveis) {
    if (falta <= 0) break;
    const tirar = Math.min(falta, lote.saldo);
    partes.push({
      loteId: lote.id,
      quantidade: tirar,
      custoUnitarioCentavos: lote.custoUnitarioCentavos,
    });
    falta -= tirar;
  }
  const custoCentavos = partes.reduce((s, p) => s + p.quantidade * p.custoUnitarioCentavos, 0);
  return { ok: true, partes, custoCentavos };
}

export type EstadoValidade = "VENCIDO" | "CRITICO" | "ATENCAO" | "OK";

export const ROTULO_VALIDADE: Record<EstadoValidade, string> = {
  VENCIDO: "Vencido",
  CRITICO: "Vence em até 7 dias",
  ATENCAO: "Vence em até 30 dias",
  OK: "OK",
};

/** Rotulo com os prazos configurados (padrao 30 e 7 dias). */
export function rotuloValidade(estado: EstadoValidade, aviso = 30, critico = 7): string {
  if (estado === "CRITICO") return `Vence em até ${critico} dias`;
  if (estado === "ATENCAO") return `Vence em até ${aviso} dias`;
  return ROTULO_VALIDADE[estado];
}

/** Estado de validade de um lote em relacao a hoje, com os prazos de aviso configurados. */
export function estadoValidade(
  validade: DataISO,
  hoje: DataISO,
  diasAviso = 30,
  diasCritico = 7,
): EstadoValidade {
  if (loteVencido(validade, hoje)) return "VENCIDO";
  if (validade <= somarDias(hoje, diasCritico)) return "CRITICO";
  if (validade <= somarDias(hoje, diasAviso)) return "ATENCAO";
  return "OK";
}

/** "R$ 1.234,56" com o formato brasileiro (Intl). */
export function formatarReais(centavos: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    centavos / 100,
  );
}

/** "1.400" com separador de milhar brasileiro. */
export function formatarNumero(n: number): string {
  return new Intl.NumberFormat("pt-BR").format(n);
}

/**
 * Le um valor em reais digitado ("2,75", "2.75", "R$ 1.234,5", "0") e devolve centavos.
 * Aceita zero; null quando o texto nao e um valor valido.
 */
export function lerReais(texto: string): number | null {
  let s = texto.replace(/R\$|\s/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

/** "2,75" a partir de centavos, para preencher campos de valor. */
export function centavosParaTexto(centavos: number): string {
  return (centavos / 100).toFixed(2).replace(".", ",");
}
