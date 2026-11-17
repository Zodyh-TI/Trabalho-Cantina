// "Resumo do mes" do Painel. Modulo puro: recebe o que o servidor somou no banco e monta
// os numeros e as variacoes em relacao ao mes anterior.
import type { DataISO } from "./datas";

export type CategoriaGasto = "LANCHE" | "BEBIDA" | "BISCOITO";

export interface PeriodoMes {
  /** Custo das saidas de estoque por entrega (liquido de estornos), em centavos. */
  gastoPorCategoria: Record<CategoriaGasto, number>;
  /** Entregas marcadas como entregues no periodo. */
  entregues: number;
  /** Entregas do mes inteiro que nao foram canceladas (planejadas + entregues). */
  planejadas: number;
  /** Soma das quantidades realmente entregues (item principal) no periodo. */
  quantidadeEntregue: number;
  /** Soma das quantidades planejadas das entregas entregues no periodo. */
  quantidadePlanejada: number;
}

export interface LinhaCategoria {
  categoria: CategoriaGasto;
  valor: number;
  /** Percentual do gasto do mes, inteiro (0 a 100). */
  percentual: number;
  variacao: number | null;
}

export interface ResumoMes {
  gasto: number;
  variacaoGasto: number | null;
  categorias: LinhaCategoria[];
  /** Centavos por aluno por dia letivo; null sem entrega no periodo. */
  custoPorAluno: number | null;
  variacaoCustoPorAluno: number | null;
  entregues: number;
  planejadas: number;
  variacaoEntregues: number;
  /** Entregue menos planejado (pode ser negativo). */
  diferenca: number;
  variacaoDiferenca: number;
}

const CATEGORIAS: CategoriaGasto[] = ["LANCHE", "BEBIDA", "BISCOITO"];

function total(p: PeriodoMes): number {
  return CATEGORIAS.reduce((s, c) => s + p.gastoPorCategoria[c], 0);
}

/** Variacao percentual com uma casa (null quando o mes anterior e zero). */
export function variacaoPercentual(atual: number, anterior: number): number | null {
  if (anterior <= 0) return null;
  return Math.round(((atual - anterior) / anterior) * 1000) / 10;
}

function custoPorAluno(p: PeriodoMes): number | null {
  return p.quantidadeEntregue > 0 ? Math.round(total(p) / p.quantidadeEntregue) : null;
}

export function montarResumoMes(atual: PeriodoMes, anterior: PeriodoMes): ResumoMes {
  const gasto = total(atual);
  const custo = custoPorAluno(atual);
  const custoAnterior = custoPorAluno(anterior);
  return {
    gasto,
    variacaoGasto: variacaoPercentual(gasto, total(anterior)),
    categorias: CATEGORIAS.map((categoria) => ({
      categoria,
      valor: atual.gastoPorCategoria[categoria],
      percentual: gasto > 0 ? Math.round((atual.gastoPorCategoria[categoria] / gasto) * 100) : 0,
      variacao: variacaoPercentual(
        atual.gastoPorCategoria[categoria],
        anterior.gastoPorCategoria[categoria],
      ),
    })),
    custoPorAluno: custo,
    variacaoCustoPorAluno:
      custo !== null && custoAnterior !== null ? variacaoPercentual(custo, custoAnterior) : null,
    entregues: atual.entregues,
    planejadas: atual.planejadas,
    variacaoEntregues: atual.entregues - anterior.entregues,
    diferenca: atual.quantidadeEntregue - atual.quantidadePlanejada,
    variacaoDiferenca:
      atual.quantidadeEntregue -
      atual.quantidadePlanejada -
      (anterior.quantidadeEntregue - anterior.quantidadePlanejada),
  };
}

/**
 * Periodos comparados: do dia 1 ate hoje no mes atual, e do dia 1 ate o mesmo dia (ou o
 * ultimo dia, se o mes anterior for mais curto) no mes anterior.
 */
export function periodosDoMes(hoje: DataISO): {
  atual: { inicio: DataISO; fim: DataISO; fimMes: DataISO };
  anterior: { inicio: DataISO; fim: DataISO; fimMes: DataISO };
} {
  const [a, m, d] = hoje.split("-").map(Number);
  const iso = (ano: number, mes: number, dia: number) =>
    new Date(Date.UTC(ano, mes - 1, dia)).toISOString().slice(0, 10);
  const ultimoDia = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const aa = m === 1 ? a - 1 : a;
  const ma = m === 1 ? 12 : m - 1;
  return {
    atual: { inicio: iso(a, m, 1), fim: hoje, fimMes: iso(a, m, ultimoDia(a, m)) },
    anterior: {
      inicio: iso(aa, ma, 1),
      fim: iso(aa, ma, Math.min(d, ultimoDia(aa, ma))),
      fimMes: iso(aa, ma, ultimoDia(aa, ma)),
    },
  };
}
