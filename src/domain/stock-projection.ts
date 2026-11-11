// Projecao de ruptura de estoque e aviso de pedido. Modulo puro, sem banco.
//
// 1. Consumo medio: saidas do item nos ultimos N dias letivos / dias letivos da janela.
//    Com menos de 10 dias letivos de historico, a media e estimada pelo cardapio planejado
//    (ou pelo catalogo) e por alunosAtendidosPorDia, e a projecao fica marcada como estimada.
// 2. Simulacao dia a dia pelos proximos dias letivos: dia com cardapio usa a quantidade
//    planejada (zero se o item nao esta no dia); dia sem cardapio usa a media. Lotes que
//    vencem antes de serem usados saem do saldo (e viram aviso de perda).
// 3. Ruptura: primeiro dia em que o saldo nao cobre a necessidade.
// 4. Data limite do pedido: ruptura menos a antecedencia (dias corridos).
// 5. Sugestao: consumo dos proximos M dias letivos menos o saldo utilizavel.
import { somarDias, type DataISO } from "./datas";
import { lotesFefo, type LoteSaldo } from "./estoque";
import { ehLetivo, type Calendario } from "./menu-rules";

export interface OpcoesProjecao {
  /** Janela da media de consumo, em dias letivos (padrao 40). */
  janelaMediaDiasLetivos: number;
  /** Abaixo disso a projecao e estimada (padrao 10). */
  minimoHistoricoDiasLetivos: number;
  /** Antecedencia do pedido em dias corridos (padrao 30). */
  antecedenciaPedidoDias: number;
  /** Dias letivos cobertos pela sugestao de pedido (padrao 60). */
  coberturaSugestaoDiasLetivos: number;
  /** Dias antes da ruptura em que um aviso ja solicitado volta, em vermelho (padrao 7). */
  diasAvisoCritico: number;
}

export const OPCOES_PROJECAO_PADRAO: OpcoesProjecao = {
  janelaMediaDiasLetivos: 40,
  minimoHistoricoDiasLetivos: 10,
  antecedenciaPedidoDias: 30,
  coberturaSugestaoDiasLetivos: 60,
  diasAvisoCritico: 7,
};

export interface EntradaProjecao {
  hoje: DataISO;
  /** Lotes do item com o saldo atual. */
  lotes: readonly LoteSaldo[];
  /** Saidas por entrega (quantidade positiva) por data, do item. */
  saidasPorDia: Readonly<Record<DataISO, number>>;
  /** Primeiro dia com historico de consumo registrado (null = sem historico). */
  inicioHistorico: DataISO | null;
  calendario: Calendario;
  /** Ultimo dia simulado: fim do ano letivo. Ruptura depois disso nao gera aviso. */
  fimSimulacao: DataISO;
  /** Quantidade planejada do item por data; data presente com 0 = cardapio sem o item. */
  planejado: Readonly<Record<DataISO, number>>;
  /** Hoje ainda consome (a entrega de hoje nao foi marcada como entregue). */
  hojeConsome: boolean;
  /** Para a estimativa sem historico: alunos atendidos por dia. */
  alunosPorDia: number;
  /** Para a estimativa sem historico: fracao dos dias letivos em que o item aparece. */
  participacaoEstimada: number;
  opcoes?: Partial<OpcoesProjecao>;
}

export interface PerdaPrevista {
  loteId: string;
  codigoLote?: string | null;
  validade: DataISO;
  quantidade: number;
}

export interface PontoProjecao {
  data: DataISO;
  saldo: number;
}

export interface Projecao {
  consumoMedio: number;
  estimada: boolean;
  diasHistorico: number;
  saldoUtil: number;
  /** null quando o estoque dura ate o fim da simulacao (fim do ano letivo). */
  ruptura: DataISO | null;
  dataLimitePedido: DataISO | null;
  /** Dias letivos cobertos pelo saldo (ate a ruptura, ou todos os simulados). */
  cobertura: number;
  sugestaoPedido: number;
  perdas: PerdaPrevista[];
  /** Saldo projetado ao fim de cada dia letivo simulado (para a linha tracejada). */
  serie: PontoProjecao[];
}

/** Dias letivos anteriores a `hoje`, do mais recente para tras, limitados a `n`. */
export function ultimosDiasLetivos(
  hoje: DataISO,
  n: number,
  calendario: Calendario,
  desde: DataISO,
): DataISO[] {
  const dias: DataISO[] = [];
  for (let d = somarDias(hoje, -1); d >= desde && dias.length < n; d = somarDias(d, -1)) {
    if (ehLetivo(d, calendario)) dias.push(d);
  }
  return dias;
}

/** Consumo medio por dia letivo e se ele e estimado (historico curto). */
export function consumoMedio(e: EntradaProjecao, o: OpcoesProjecao) {
  const janela = e.inicioHistorico
    ? ultimosDiasLetivos(e.hoje, o.janelaMediaDiasLetivos, e.calendario, e.inicioHistorico)
    : [];
  if (janela.length < o.minimoHistoricoDiasLetivos) {
    return {
      media: e.alunosPorDia * e.participacaoEstimada,
      estimada: true,
      diasHistorico: janela.length,
    };
  }
  const total = janela.reduce((s, d) => s + (e.saidasPorDia[d] ?? 0), 0);
  return { media: total / janela.length, estimada: false, diasHistorico: janela.length };
}

/** Necessidade do item num dia letivo: planejada, se ha cardapio; senao a media. */
function necessidade(e: EntradaProjecao, data: DataISO, media: number): number {
  const planejada = e.planejado[data];
  return planejada === undefined ? media : planejada;
}

export function projetarEstoque(e: EntradaProjecao): Projecao {
  const o = { ...OPCOES_PROJECAO_PADRAO, ...e.opcoes };
  const { media, estimada, diasHistorico } = consumoMedio(e, o);

  const lotes = lotesFefo(e.lotes, e.hoje).map((l) => ({ ...l }));
  const saldoUtil = lotes.reduce((s, l) => s + l.saldo, 0);
  const perdas: PerdaPrevista[] = [];
  const serie: PontoProjecao[] = [];
  let ruptura: DataISO | null = null;
  let cobertura = 0;
  let consumoSugestao = 0;
  let diasSugestao = 0;

  const inicio = e.hojeConsome ? e.hoje : somarDias(e.hoje, 1);
  for (let d = inicio; d <= e.fimSimulacao; d = somarDias(d, 1)) {
    if (!ehLetivo(d, e.calendario)) continue;

    // Lotes vencidos antes do dia saem do saldo: perda prevista.
    for (const lote of lotes) {
      if (lote.saldo > 0 && lote.validade < d) {
        perdas.push({
          loteId: lote.id,
          codigoLote: lote.codigoLote,
          validade: lote.validade,
          quantidade: Math.round(lote.saldo),
        });
        lote.saldo = 0;
      }
    }

    const precisa = necessidade(e, d, media);
    if (diasSugestao < o.coberturaSugestaoDiasLetivos) {
      consumoSugestao += precisa;
      diasSugestao += 1;
    }
    if (ruptura) continue;

    const disponivel = lotes.reduce((s, l) => s + l.saldo, 0);
    if (precisa > 0 && disponivel + 1e-9 < precisa) {
      ruptura = d;
      serie.push({ data: d, saldo: 0 });
      continue;
    }
    let falta = precisa;
    for (const lote of lotes) {
      if (falta <= 0) break;
      const tirar = Math.min(falta, lote.saldo);
      lote.saldo -= tirar;
      falta -= tirar;
    }
    cobertura += 1;
    serie.push({ data: d, saldo: Math.round(lotes.reduce((s, l) => s + l.saldo, 0)) });
  }

  const dataLimitePedido = ruptura ? somarDias(ruptura, -o.antecedenciaPedidoDias) : null;
  return {
    consumoMedio: media,
    estimada,
    diasHistorico,
    saldoUtil,
    ruptura,
    dataLimitePedido,
    cobertura,
    sugestaoPedido: Math.max(0, Math.ceil(consumoSugestao - saldoUtil)),
    perdas,
    serie,
  };
}

export type EstadoAviso = "NENHUM" | "AVISO" | "CRITICO" | "SOLICITADO";

/**
 * Estado do aviso de reposicao. Avisa quando hoje >= data limite do pedido. Depois de
 * "Marcar como solicitado" o aviso some ate o proximo recebimento, ou ate faltar
 * `diasAvisoCritico` para a ruptura, quando volta como critico.
 */
export function estadoAvisoReposicao(
  p: Pick<Projecao, "ruptura" | "dataLimitePedido">,
  hoje: DataISO,
  solicitadoEm: DataISO | null,
  ultimoRecebimento: DataISO | null,
  diasAvisoCritico = OPCOES_PROJECAO_PADRAO.diasAvisoCritico,
): EstadoAviso {
  if (!p.ruptura || !p.dataLimitePedido || hoje < p.dataLimitePedido) return "NENHUM";
  const critico = p.ruptura <= somarDias(hoje, diasAvisoCritico);
  const solicitadoValido =
    solicitadoEm !== null && !(ultimoRecebimento && ultimoRecebimento >= solicitadoEm);
  if (solicitadoValido) return critico ? "CRITICO" : "SOLICITADO";
  return critico ? "CRITICO" : "AVISO";
}

/**
 * Participacao estimada de um item nos dias letivos, quando nao ha historico:
 * pelo cardapio planejado (fracao dos dias planejados que tem o item) ou, sem cardapio,
 * pelo catalogo (dias da categoria na semana / itens ativos da categoria).
 */
export function participacaoEstimada(
  itemId: string,
  categoria: "LANCHE" | "BEBIDA" | "BISCOITO",
  itensAtivosDaCategoria: number,
  diasPlanejados: ReadonlyArray<{ itemPrincipalId: string; bebidaId: string }>,
): number {
  if (diasPlanejados.length > 0) {
    const com = diasPlanejados.filter(
      (d) => d.itemPrincipalId === itemId || d.bebidaId === itemId,
    ).length;
    return com / diasPlanejados.length;
  }
  if (itensAtivosDaCategoria <= 0) return 0;
  const fracaoDias = categoria === "LANCHE" ? 3 / 5 : categoria === "BISCOITO" ? 2 / 5 : 1;
  return fracaoDias / itensAtivosDaCategoria;
}
