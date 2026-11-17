import "server-only";
import { formatarDiaMes, hojeNaEscola, somarDias, type DataISO } from "@/domain/datas";
import { estadoValidade, formatarNumero, type EstadoValidade } from "@/domain/estoque";
import { ehLetivo, type Categoria } from "@/domain/menu-rules";
import {
  estadoAvisoReposicao,
  participacaoEstimada,
  projetarEstoque,
  type EstadoAviso,
  type Projecao,
} from "@/domain/stock-projection";
import { db } from "@/lib/db";
import { carregarAnoLetivo, carregarCalendario, carregarConfiguracao } from "./consultas";

export interface LinhaEstoque {
  id: string;
  nome: string;
  categoria: Categoria;
  unidade: string;
  controlado: boolean;
  saldo: number;
  consumoMedio: number;
  estimada: boolean;
  cobertura: number;
  /** A projecao chegou ao fim do ano letivo sem ruptura. */
  coberturaAteFim: boolean;
  ruptura: DataISO | null;
  dataLimitePedido: DataISO | null;
  sugestaoPedido: number;
  proximaValidade: DataISO | null;
  estadoValidade: EstadoValidade | null;
  aviso: EstadoAviso;
  solicitadoPor: string | null;
  perdas: Projecao["perdas"];
  serieProjecao: Projecao["serie"];
  custoReferenciaCentavos: number;
}

export interface Alerta {
  id: string;
  tipo: "REPOSICAO" | "VALIDADE" | "VENCIDO" | "PERDA";
  critico: boolean;
  texto: string;
  /** Texto em negrito no inicio. */
  titulo?: string;
  itemId?: string;
  loteId?: string;
  podeSolicitar?: boolean;
}

/**
 * Situacao do estoque de todos os itens ativos: saldo, projecao de ruptura, validade e
 * alertas. Tudo agregado no banco (groupBy por lote, item e data), sem carregar o ano.
 */
export async function situacaoEstoque(hoje: DataISO = hojeNaEscola()) {
  const [config, ano, itens] = await Promise.all([
    carregarConfiguracao(),
    carregarAnoLetivo(),
    db.item.findMany({ where: { ativo: true }, orderBy: [{ categoria: "asc" }, { nome: "asc" }] }),
  ]);
  const fim = ano && ano.fim >= hoje ? ano.fim : somarDias(hoje, 365);
  // Janela de historico: dias corridos suficientes para N dias letivos com folga.
  const inicioJanela = somarDias(hoje, -Math.ceil(config.janelaMediaDiasLetivos * 2.2) - 30);

  const [lotes, saldosLote, saidas, primeiraSaida, ultimaEntrada, alertas, calendario, planejadas] =
    await Promise.all([
      db.lote.findMany({ where: { item: { ativo: true } } }),
      db.movimentacaoEstoque.groupBy({ by: ["loteId"], _sum: { quantidade: true } }),
      db.movimentacaoEstoque.groupBy({
        by: ["itemId", "data"],
        where: { entregaId: { not: null }, data: { gte: inicioJanela, lt: hoje } },
        _sum: { quantidade: true },
      }),
      db.movimentacaoEstoque.groupBy({
        by: ["itemId"],
        where: { tipo: "SAIDA_ENTREGA" },
        _min: { data: true },
      }),
      db.movimentacaoEstoque.groupBy({
        by: ["itemId"],
        where: { tipo: "ENTRADA" },
        _max: { data: true },
      }),
      db.alertaEstoque.findMany({ where: { tipo: "REPOSICAO", resolvidoEm: null } }),
      carregarCalendario(inicioJanela, fim),
      db.entrega.findMany({
        where: { data: { gte: hoje, lte: fim }, status: "PLANEJADA" },
        select: { data: true, itemPrincipalId: true, bebidaId: true, quantidade: true },
      }),
    ]);

  const saldoLote = new Map(saldosLote.map((s) => [s.loteId, s._sum.quantidade ?? 0]));
  const lotesPorItem = new Map<string, typeof lotes>();
  for (const l of lotes) lotesPorItem.set(l.itemId, [...(lotesPorItem.get(l.itemId) ?? []), l]);
  const saidasPorItem = new Map<string, Record<DataISO, number>>();
  for (const s of saidas) {
    const mapa = saidasPorItem.get(s.itemId) ?? {};
    mapa[s.data] = -(s._sum.quantidade ?? 0);
    saidasPorItem.set(s.itemId, mapa);
  }
  const inicioHistorico = new Map(primeiraSaida.map((p) => [p.itemId, p._min.data]));
  const ultimoRecebimento = new Map(ultimaEntrada.map((u) => [u.itemId, u._max.data]));
  const alertaPorItem = new Map(alertas.map((a) => [a.itemId, a]));
  const hojeConsome = ehLetivo(hoje, calendario) && planejadas.some((e) => e.data === hoje);
  const diasPlanejados = planejadas.filter((e) => ehLetivo(e.data, calendario));
  const ativosPorCategoria = (c: Categoria) => itens.filter((i) => i.categoria === c).length;

  const linhas: LinhaEstoque[] = itens.map((item) => {
    const doItem = (lotesPorItem.get(item.id) ?? []).map((l) => ({
      id: l.id,
      validade: l.validade,
      saldo: saldoLote.get(l.id) ?? 0,
      custoUnitarioCentavos: l.custoUnitarioCentavos,
      codigoLote: l.codigoLote,
    }));
    const planejado: Record<DataISO, number> = {};
    for (const e of diasPlanejados) {
      const usa = e.itemPrincipalId === item.id || e.bebidaId === item.id;
      planejado[e.data] = usa ? (e.quantidade ?? config.alunosAtendidosPorDia) : 0;
    }
    const projecao = projetarEstoque({
      hoje,
      lotes: doItem,
      saidasPorDia: saidasPorItem.get(item.id) ?? {},
      inicioHistorico: inicioHistorico.get(item.id) ?? null,
      calendario,
      fimSimulacao: fim,
      planejado,
      hojeConsome,
      alunosPorDia: config.alunosAtendidosPorDia,
      participacaoEstimada: participacaoEstimada(
        item.id,
        item.categoria,
        ativosPorCategoria(item.categoria),
        diasPlanejados,
      ),
      opcoes: {
        janelaMediaDiasLetivos: config.janelaMediaDiasLetivos,
        antecedenciaPedidoDias: config.antecedenciaPedidoDias,
        coberturaSugestaoDiasLetivos: config.coberturaSugestaoDiasLetivos,
        diasAvisoCritico: config.diasAvisoCritico,
      },
    });
    const comSaldo = doItem
      .filter((l) => l.saldo > 0)
      .sort((a, b) => a.validade.localeCompare(b.validade));
    const proximaValidade = comSaldo[0]?.validade ?? null;
    const alerta = alertaPorItem.get(item.id);
    // Dia civil da escola (America/Sao_Paulo), nao o dia em UTC.
    const solicitadoEm = alerta?.solicitadoEm ? hojeNaEscola(alerta.solicitadoEm) : null;
    const controlado = doItem.length > 0;
    return {
      id: item.id,
      nome: item.nome,
      categoria: item.categoria,
      unidade: item.unidade,
      controlado,
      saldo: doItem.reduce((s, l) => s + Math.max(0, l.saldo), 0),
      consumoMedio: projecao.consumoMedio,
      estimada: projecao.estimada,
      cobertura: projecao.cobertura,
      coberturaAteFim: projecao.ruptura === null,
      ruptura: projecao.ruptura,
      dataLimitePedido: projecao.dataLimitePedido,
      sugestaoPedido: projecao.sugestaoPedido,
      proximaValidade,
      estadoValidade: proximaValidade
        ? estadoValidade(proximaValidade, hoje, config.diasAvisoValidade, config.diasAvisoCritico)
        : null,
      aviso: controlado
        ? estadoAvisoReposicao(
            projecao,
            hoje,
            solicitadoEm,
            ultimoRecebimento.get(item.id) ?? null,
            config.diasAvisoCritico,
          )
        : "NENHUM",
      solicitadoPor: alerta?.solicitadoPor ?? null,
      perdas: projecao.perdas,
      serieProjecao: projecao.serie,
      custoReferenciaCentavos: item.custoReferenciaCentavos,
    };
  });

  // Ordenada por menor cobertura; itens nao controlados no fim.
  linhas.sort(
    (a, b) =>
      Number(b.controlado) - Number(a.controlado) ||
      Number(a.coberturaAteFim) - Number(b.coberturaAteFim) ||
      a.cobertura - b.cobertura ||
      a.nome.localeCompare(b.nome, "pt-BR"),
  );

  // Lotes com saldo e estado de validade.
  const nomeItem = new Map(itens.map((i) => [i.id, i.nome]));
  const lotesSaldo = lotes
    .map((l) => ({
      id: l.id,
      itemId: l.itemId,
      item: nomeItem.get(l.itemId) ?? "",
      codigoLote: l.codigoLote,
      validade: l.validade,
      recebido: l.quantidadeRecebida,
      saldo: saldoLote.get(l.id) ?? 0,
      custoUnitarioCentavos: l.custoUnitarioCentavos,
      estado: estadoValidade(l.validade, hoje, config.diasAvisoValidade, config.diasAvisoCritico),
    }))
    .filter((l) => l.saldo > 0)
    .sort((a, b) => a.validade.localeCompare(b.validade));

  return {
    hoje,
    ano: ano ? { inicio: ano.inicio, fim: ano.fim } : null,
    config,
    linhas,
    lotes: lotesSaldo,
    alertas: montarAlertas(linhas, lotesSaldo, hoje, config),
  };
}

function montarAlertas(
  linhas: LinhaEstoque[],
  lotes: Array<{
    id: string;
    itemId: string;
    item: string;
    codigoLote: string | null;
    validade: DataISO;
    saldo: number;
    estado: EstadoValidade;
  }>,
  hoje: DataISO,
  config: { diasAvisoCritico: number; diasAvisoValidade: number },
): Alerta[] {
  const alertas: Alerta[] = [];
  for (const l of linhas) {
    if ((l.aviso === "AVISO" || l.aviso === "CRITICO") && l.ruptura) {
      const dias = Math.round(
        (Date.parse(`${l.ruptura}T00:00:00Z`) - Date.parse(`${hoje}T00:00:00Z`)) / 86_400_000,
      );
      alertas.push({
        id: `reposicao-${l.id}`,
        tipo: "REPOSICAO",
        critico: l.aviso === "CRITICO",
        titulo: `Solicitar reposição de ${l.nome}.`,
        texto: `Estoque previsto até ${formatarDiaMes(l.ruptura)} (${dias} ${dias === 1 ? "dia" : "dias"}). Sugestão de pedido: ${formatarNumero(l.sugestaoPedido)} unidades.${l.estimada ? " Projeção estimada." : ""}`,
        itemId: l.id,
        podeSolicitar: true,
      });
    }
  }
  const vencidos = lotes.filter((l) => l.estado === "VENCIDO");
  for (const l of vencidos) {
    alertas.push({
      id: `vencido-${l.id}`,
      tipo: "VENCIDO",
      critico: true,
      titulo: `${l.item} vencido.`,
      texto: `${l.codigoLote ? `Lote ${l.codigoLote}: ` : ""}${formatarNumero(l.saldo)} unidades venceram em ${formatarDiaMes(l.validade)}.`,
      itemId: l.itemId,
      loteId: l.id,
    });
  }
  const criticos = lotes.filter((l) => l.estado === "CRITICO");
  if (criticos.length > 0) {
    const primeiro = criticos[0];
    alertas.push({
      id: "validade-critica",
      tipo: "VALIDADE",
      critico: true,
      texto: `${criticos.length} ${criticos.length === 1 ? "lote vence" : "lotes vencem"} nos próximos ${config.diasAvisoCritico} dias. ${primeiro.item}${primeiro.codigoLote ? ` (lote ${primeiro.codigoLote})` : ""} vence em ${formatarDiaMes(primeiro.validade)} com ${formatarNumero(primeiro.saldo)} unidades.`,
      itemId: primeiro.itemId,
    });
  }
  const atencao = lotes.filter((l) => l.estado === "ATENCAO");
  if (atencao.length > 0) {
    alertas.push({
      id: "validade-atencao",
      tipo: "VALIDADE",
      critico: false,
      texto: `${atencao.length} ${atencao.length === 1 ? "lote vence" : "lotes vencem"} em até ${config.diasAvisoValidade} dias.`,
    });
  }
  for (const l of linhas) {
    const perda = l.perdas.reduce((s, p) => s + p.quantidade, 0);
    if (perda > 0) {
      alertas.push({
        id: `perda-${l.id}`,
        tipo: "PERDA",
        critico: false,
        texto: `${formatarNumero(perda)} unidades de ${l.nome} devem vencer antes do uso. Considere antecipar no cardápio.`,
        itemId: l.id,
      });
    }
  }
  return alertas;
}

/** Quantidade de alertas para o sino da barra e o card do painel. */
export async function contarAlertasEstoque(hoje: DataISO = hojeNaEscola()) {
  const s = await situacaoEstoque(hoje);
  return {
    total: s.alertas.length,
    reposicao: s.alertas.filter((a) => a.tipo === "REPOSICAO").length,
    validade: s.alertas.filter((a) => a.tipo === "VALIDADE" || a.tipo === "VENCIDO").length,
    alertas: s.alertas,
  };
}

// Grafico ---------------------------------------------------------------------------

export interface FiltroGrafico {
  modo: "produto" | "categoria";
  itens: string[];
  categorias: Categoria[];
  de: DataISO;
  ate: DataISO;
}

export interface SerieGrafico {
  id: string;
  nome: string;
  /** Saldo de fim de dia; null depois de hoje. */
  historico: Array<number | null>;
  /** Projecao a partir de hoje (inclusive) ate a ruptura; null fora disso. */
  projecao: Array<number | null>;
  ruptura: DataISO | null;
  dataLimitePedido: DataISO | null;
}

/**
 * Serie diaria de saldo por produto (ou somada por categoria) entre de e ate: saldo de
 * fim de dia a partir das movimentacoes (agregadas por item e data) e, depois de hoje, a
 * projecao tracejada ate a ruptura. Marca os recebimentos do periodo.
 */
export async function serieGrafico(
  filtro: FiltroGrafico,
  linhas: LinhaEstoque[],
  hoje: DataISO = hojeNaEscola(),
) {
  const datas: DataISO[] = [];
  for (let d = filtro.de; d <= filtro.ate && datas.length < 800; d = somarDias(d, 1)) datas.push(d);
  const grupos =
    filtro.modo === "categoria"
      ? filtro.categorias.map((c) => ({
          id: c,
          nome: { LANCHE: "Lanche", BEBIDA: "Bebida", BISCOITO: "Biscoito" }[c],
          itens: linhas.filter((l) => l.categoria === c),
        }))
      : linhas
          .filter((l) => filtro.itens.includes(l.id))
          .map((l) => ({ id: l.id, nome: l.nome, itens: [l] }));
  const ids = [...new Set(grupos.flatMap((g) => g.itens.map((i) => i.id)))];
  if (ids.length === 0) return { datas, series: [] as SerieGrafico[], recebimentos: [], hoje };

  const ateHistorico = filtro.ate < hoje ? filtro.ate : hoje;
  const [antes, diario, entradas] = await Promise.all([
    db.movimentacaoEstoque.groupBy({
      by: ["itemId"],
      where: { itemId: { in: ids }, data: { lt: filtro.de } },
      _sum: { quantidade: true },
    }),
    db.movimentacaoEstoque.groupBy({
      by: ["itemId", "data"],
      where: { itemId: { in: ids }, data: { gte: filtro.de, lte: ateHistorico } },
      _sum: { quantidade: true },
    }),
    db.movimentacaoEstoque.groupBy({
      by: ["data"],
      where: { itemId: { in: ids }, tipo: "ENTRADA", data: { gte: filtro.de, lte: filtro.ate } },
      _sum: { quantidade: true },
    }),
  ]);
  const base = new Map(antes.map((a) => [a.itemId, a._sum.quantidade ?? 0]));
  const delta = new Map(diario.map((d) => [`${d.itemId}|${d.data}`, d._sum.quantidade ?? 0]));

  const series: SerieGrafico[] = grupos.map((g) => {
    const historico: Array<number | null> = [];
    const projecao: Array<number | null> = [];
    const saldo = new Map(g.itens.map((i) => [i.id, base.get(i.id) ?? 0]));
    const projetado = new Map(
      g.itens.map((i) => [i.id, new Map(i.serieProjecao.map((p) => [p.data, p.saldo]))]),
    );
    const ultimoProjetado = new Map(g.itens.map((i) => [i.id, i.saldo]));
    const ruptura =
      g.itens
        .map((i) => i.ruptura)
        .filter((r): r is DataISO => !!r)
        .sort()[0] ?? null;
    for (const d of datas) {
      if (d <= hoje) {
        for (const i of g.itens)
          saldo.set(i.id, (saldo.get(i.id) ?? 0) + (delta.get(`${i.id}|${d}`) ?? 0));
        const total = g.itens.reduce((s, i) => s + (saldo.get(i.id) ?? 0), 0);
        historico.push(total);
        projecao.push(d === hoje ? total : null);
      } else {
        historico.push(null);
        let total = 0;
        for (const i of g.itens) {
          const p = projetado.get(i.id)?.get(d);
          if (p !== undefined) ultimoProjetado.set(i.id, p);
          total += ultimoProjetado.get(i.id) ?? 0;
        }
        // A linha tracejada vai ate a ruptura (inclusive) e para.
        projecao.push(ruptura && d > ruptura ? null : total);
      }
    }
    return {
      id: g.id,
      nome: g.nome,
      historico,
      projecao,
      ruptura,
      dataLimitePedido: ruptura
        ? (g.itens.find((i) => i.ruptura === ruptura)?.dataLimitePedido ?? null)
        : null,
    };
  });

  return {
    datas,
    series,
    recebimentos: entradas.map((e) => ({ data: e.data, quantidade: e._sum.quantidade ?? 0 })),
    hoje,
  };
}

/** Movimentacoes recentes (historico de entradas, saidas, ajustes e descartes). */
export async function movimentacoesRecentes(limite = 150, itemId?: string) {
  const registros = await db.movimentacaoEstoque.findMany({
    where: itemId ? { itemId } : undefined,
    orderBy: [{ data: "desc" }, { criadoEm: "desc" }],
    take: limite,
    include: {
      item: { select: { nome: true } },
      lote: { select: { codigoLote: true } },
      usuario: { select: { nome: true } },
    },
  });
  return registros.map((m) => ({
    id: m.id,
    data: m.data,
    tipo: m.tipo,
    item: m.item.nome,
    lote: m.lote.codigoLote,
    quantidade: m.quantidade,
    motivo: m.motivo,
    usuario: m.usuario.nome,
  }));
}

/** Recebimentos recentes (para estorno) e fornecedores. */
export async function recebimentosEFornecedores() {
  const [recebimentos, fornecedores] = await Promise.all([
    db.recebimento.findMany({
      orderBy: [{ data: "desc" }, { criadoEm: "desc" }],
      take: 30,
      include: {
        fornecedor: { select: { nome: true } },
        lotes: {
          select: {
            quantidadeRecebida: true,
            custoUnitarioCentavos: true,
            item: { select: { nome: true } },
          },
        },
      },
    }),
    db.fornecedor.findMany({ orderBy: { nome: "asc" } }),
  ]);
  return {
    recebimentos: recebimentos.map((r) => ({
      id: r.id,
      data: r.data,
      fornecedor: r.fornecedor?.nome ?? null,
      documento: r.documento,
      estornado: r.estornado,
      itens: r.lotes
        .map((l) => `${formatarNumero(l.quantidadeRecebida)} ${l.item.nome}`)
        .join(", "),
      totalCentavos: r.lotes.reduce(
        (s, l) => s + l.quantidadeRecebida * l.custoUnitarioCentavos,
        0,
      ),
    })),
    fornecedores: fornecedores.map((f) => ({
      id: f.id,
      nome: f.nome,
      cnpj: f.cnpj,
      contato: f.contato,
      ativo: f.ativo,
    })),
  };
}

/** Ultimo custo unitario recebido de cada item (preenche o recebimento). */
export async function ultimosCustos(): Promise<Record<string, number>> {
  const lotes = await db.lote.findMany({
    orderBy: { recebimento: { data: "desc" } },
    select: { itemId: true, custoUnitarioCentavos: true },
  });
  const custos: Record<string, number> = {};
  for (const l of lotes) if (!(l.itemId in custos)) custos[l.itemId] = l.custoUnitarioCentavos;
  return custos;
}
