import "server-only";
import {
  diasUteisDaSemana,
  formatarDiaMes,
  hojeNaEscola,
  inicioDaSemana,
  semanaIso,
  somarDias,
  type DataISO,
} from "@/domain/datas";
import {
  OPCOES_PADRAO,
  ehLetivo,
  type Calendario,
  type EntregaPlano,
  type ItemCardapio,
  type OpcoesRegras,
} from "@/domain/menu-rules";
import { resumoAnoLetivo } from "@/domain/ano-letivo";
import { db } from "@/lib/db";

export type StatusEntrega = "PLANEJADA" | "ENTREGUE" | "CANCELADA";

export interface EntregaRegistrada extends EntregaPlano {
  id: string;
  status: StatusEntrega;
  observacao: string | null;
  /** Alunos atendidos; null = Configuracao.alunosAtendidosPorDia. */
  quantidade: number | null;
  /** Quantidade realmente entregue (so em ENTREGUE). */
  quantidadePrincipal: number | null;
  quantidadeBebida: number | null;
}

export async function carregarItens(opcoes: { incluirInativos?: boolean } = {}) {
  const itens = await db.item.findMany({
    where: opcoes.incluirInativos ? undefined : { ativo: true },
    orderBy: [{ categoria: "asc" }, { nome: "asc" }],
  });
  return itens satisfies ItemCardapio[];
}

/** Registro do calendario no formato do dominio (sabado de reposicao vira o tipo de entrega). */
export function valorCalendario(d: {
  letivo: boolean;
  tipo: string;
  tipoEntregaReposicao: string | null;
}): boolean | "LANCHE" | "BISCOITO" {
  if (
    d.letivo &&
    d.tipo === "REPOSICAO" &&
    (d.tipoEntregaReposicao === "LANCHE" || d.tipoEntregaReposicao === "BISCOITO")
  ) {
    return d.tipoEntregaReposicao;
  }
  return d.letivo;
}

export async function carregarCalendario(inicio: DataISO, fim: DataISO): Promise<Calendario> {
  const dias = await db.diaLetivo.findMany({ where: { data: { gte: inicio, lte: fim } } });
  return Object.fromEntries(dias.map((d) => [d.data, valorCalendario(d)]));
}

/** Ano letivo ativo (um por vez). */
export async function carregarAnoLetivo() {
  return db.anoLetivo.findFirst({ where: { ativo: true } });
}

/** Contador do ano letivo ativo; null quando nao ha ano letivo cadastrado. */
export async function resumoDoAno(hoje: DataISO = hojeNaEscola()) {
  const ano = await carregarAnoLetivo();
  if (!ano) return null;
  const calendario = await carregarCalendario(ano.inicio, ano.fim);
  return { ano, resumo: resumoAnoLetivo(ano, calendario, hoje) };
}

export const CONFIGURACAO_PADRAO = {
  nomeEscola: "Escola",
  alunosAtendidosPorDia: 300,
  diasAvisoValidade: 30,
  diasAvisoCritico: 7,
  antecedenciaPedidoDias: 30,
  janelaMediaDiasLetivos: 40,
  coberturaSugestaoDiasLetivos: 60,
  turmas: [] as string[],
  permitirRepetirBiscoito: true,
  permitirRepetirBebida: true,
};

export type ConfiguracaoGeral = typeof CONFIGURACAO_PADRAO;

/** Configuracao geral (linha unica), com os padroes quando ainda nao existe. */
export async function carregarConfiguracao(): Promise<ConfiguracaoGeral> {
  const c = await db.configuracao.findUnique({ where: { id: 1 } });
  if (!c) return { ...CONFIGURACAO_PADRAO, turmas: [] };
  let turmas: string[] = [];
  try {
    const lidas: unknown = JSON.parse(c.turmas);
    if (Array.isArray(lidas)) turmas = lidas.filter((t): t is string => typeof t === "string");
  } catch {
    turmas = [];
  }
  const { id: _id, turmas: _t, ...resto } = c;
  void _id;
  void _t;
  return { ...resto, turmas };
}

export async function carregarDiasLetivos(inicio: DataISO, fim: DataISO) {
  return db.diaLetivo.findMany({
    where: { data: { gte: inicio, lte: fim } },
    orderBy: { data: "asc" },
  });
}

export async function carregarOpcoesRegras(): Promise<OpcoesRegras> {
  const config = await db.configuracao.findUnique({ where: { id: 1 } });
  return config
    ? {
        permitirRepetirBiscoito: config.permitirRepetirBiscoito,
        permitirRepetirBebida: config.permitirRepetirBebida,
      }
    : OPCOES_PADRAO;
}

export async function entregasEntre(inicio: DataISO, fim: DataISO): Promise<EntregaRegistrada[]> {
  const registros = await db.entrega.findMany({
    where: { data: { gte: inicio, lte: fim } },
    include: { itemPrincipal: true, bebida: true },
    orderBy: { data: "asc" },
  });
  return registros.map((r) => ({
    id: r.id,
    data: r.data,
    itemPrincipal: r.itemPrincipal,
    bebida: r.bebida,
    status: r.status,
    observacao: r.observacao,
    quantidade: r.quantidade,
    quantidadePrincipal: r.quantidadePrincipal,
    quantidadeBebida: r.quantidadeBebida,
  }));
}

/** Pendencias simples para o sino da barra superior. */
export async function notificacoesDoUsuario(hoje: DataISO = hojeNaEscola()) {
  const segunda = inicioDaSemana(hoje);
  const proximaSegunda = somarDias(segunda, 7);
  const fim = somarDias(proximaSegunda, 6);
  const [calendario, entregas] = await Promise.all([
    carregarCalendario(segunda, fim),
    entregasEntre(segunda, fim),
  ]);
  const porData = new Map(entregas.map((e) => [e.data, e]));
  const avisos: Array<{ id: string; texto: string; href: string }> = [];

  if (ehLetivo(hoje, calendario)) {
    const deHoje = porData.get(hoje);
    if (!deHoje) {
      avisos.push({
        id: "hoje-sem",
        texto: "Não há entrega cadastrada para hoje.",
        href: "/cardapio",
      });
    } else if (deHoje.status === "PLANEJADA") {
      avisos.push({
        id: "hoje-pendente",
        texto: "A entrega de hoje ainda não foi marcada como entregue.",
        href: "/painel",
      });
    }
  }

  for (const inicioSemana of [segunda, proximaSegunda]) {
    const faltando = diasUteisDaSemana(inicioSemana).filter(
      (d) => d >= hoje && ehLetivo(d, calendario) && !porData.has(d),
    );
    if (faltando.length > 0 && !(faltando.length === 1 && faltando[0] === hoje)) {
      const { semana } = semanaIso(inicioSemana);
      avisos.push({
        id: `semana-${inicioSemana}`,
        texto: `Semana ${semana} tem ${faltando.length} ${faltando.length === 1 ? "dia" : "dias"} sem cardápio, a partir de ${formatarDiaMes(faltando[0])}.`,
        href: `/cardapio?semana=${inicioSemana}`,
      });
    }
  }

  return avisos;
}

export interface DiaGrafico {
  data: DataISO;
  rotulo: string;
  /** Linha principal: entregas realizadas (acumuladas na semana; por semana no mes). */
  valor: number;
  /** Linha de referencia: dias letivos no mesmo recorte (a meta). */
  maximo: number;
  legenda: string;
  atual: boolean;
}

export interface DadosPainel {
  hoje: DataISO;
  entregaHoje: EntregaRegistrada | null;
  hojeLetivo: boolean;
  observacaoHoje: string | null;
  semana: { entregues: number; letivos: number; planejadas: number };
  letivosRestantesMes: number;
  itensAtivos: number;
  tendencias: { hoje: number[]; semana: number[]; mes: number[]; itens: number[] };
  graficoSemana: DiaGrafico[];
  graficoMes: DiaGrafico[];
  proximas: EntregaRegistrada[];
}

const DIA_CURTO = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** Tudo que o painel mostra, em poucas consultas. */
export async function dadosPainel(hoje: DataISO = hojeNaEscola()): Promise<DadosPainel> {
  const segunda = inicioDaSemana(hoje);
  const [ano, mes] = hoje.split("-").map(Number);
  const inicioMes = `${hoje.slice(0, 8)}01`;
  const fimMes = new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10);
  // Janela: 6 semanas para tras ate 3 semanas a frente, cobrindo o mes inteiro.
  const inicio = [somarDias(segunda, -35), inicioDaSemana(inicioMes)].sort()[0];
  const fim = [somarDias(segunda, 20), fimMes].sort().at(-1)!;

  const [calendario, dias, entregas, itensAtivos, porCategoria] = await Promise.all([
    carregarCalendario(inicio, fim),
    carregarDiasLetivos(hoje, hoje),
    entregasEntre(inicio, fim),
    db.item.count({ where: { ativo: true } }),
    db.item.groupBy({ by: ["categoria"], where: { ativo: true }, _count: true }),
  ]);
  const porData = new Map(entregas.map((e) => [e.data, e]));

  const semanaAtual = diasUteisDaSemana(segunda);
  const letivosSemana = semanaAtual.filter((d) => ehLetivo(d, calendario));
  const entreguesSemana = letivosSemana.filter((d) => porData.get(d)?.status === "ENTREGUE");

  const diasMes: DataISO[] = [];
  for (let d = inicioMes; d <= fimMes; d = somarDias(d, 1)) diasMes.push(d);
  const letivosRestantesMes = diasMes.filter((d) => d >= hoje && ehLetivo(d, calendario)).length;

  // Ultimos 6 dias letivos ate hoje: 1 entregue, 0 nao.
  const ultimosLetivos: DataISO[] = [];
  for (let d = hoje; ultimosLetivos.length < 6 && d >= inicio; d = somarDias(d, -1)) {
    if (ehLetivo(d, calendario)) ultimosLetivos.unshift(d);
  }

  const semanas = [-5, -4, -3, -2, -1, 0].map((n) => somarDias(segunda, 7 * n));
  const entreguesPorSemana = semanas.map(
    (s) => diasUteisDaSemana(s).filter((d) => porData.get(d)?.status === "ENTREGUE").length,
  );

  // Semanas com pelo menos um dia util dentro do mes (um mes que comeca no domingo
  // nao ganha uma semana anterior vazia).
  const semanasDoMes = [...new Set(diasMes.map(inicioDaSemana))].filter((s) =>
    diasUteisDaSemana(s).some((d) => d >= inicioMes && d <= fimMes),
  );
  const graficoMes: DiaGrafico[] = semanasDoMes.map((s) => {
    const uteis = diasUteisDaSemana(s).filter((d) => d >= inicioMes && d <= fimMes);
    const letivos = uteis.filter((d) => ehLetivo(d, calendario));
    const entregues = letivos.filter((d) => porData.get(d)?.status === "ENTREGUE").length;
    return {
      data: s,
      rotulo: `${formatarDiaMes(uteis[0] ?? s)}`,
      valor: entregues,
      maximo: letivos.length,
      legenda: `${entregues} de ${letivos.length}`,
      atual: s === segunda,
    };
  });

  // Semana: entregas e dias letivos acumulados ate cada dia (a linha alcanca a meta).
  let entreguesAcum = 0;
  let letivosAcum = 0;
  const graficoSemana: DiaGrafico[] = semanaAtual.map((d) => {
    const entrega = porData.get(d);
    const letivo = ehLetivo(d, calendario);
    if (letivo) letivosAcum += 1;
    if (letivo && entrega?.status === "ENTREGUE") entreguesAcum += 1;
    const legenda = !letivo
      ? "Não letivo"
      : entrega
        ? { ENTREGUE: "Entregue", PLANEJADA: "Planejada", CANCELADA: "Cancelada" }[entrega.status]
        : "Sem cardápio";
    return {
      data: d,
      rotulo: `${DIA_CURTO[new Date(`${d}T00:00:00Z`).getUTCDay()]} ${formatarDiaMes(d)}`,
      valor: entreguesAcum,
      maximo: letivosAcum,
      legenda,
      atual: d === hoje,
    };
  });

  const ordemCategoria = ["LANCHE", "BEBIDA", "BISCOITO"];
  return {
    hoje,
    entregaHoje: porData.get(hoje) ?? null,
    hojeLetivo: ehLetivo(hoje, calendario),
    observacaoHoje: dias[0]?.observacao ?? null,
    semana: {
      entregues: entreguesSemana.length,
      letivos: letivosSemana.length,
      planejadas: letivosSemana.filter((d) => porData.get(d)?.status === "PLANEJADA").length,
    },
    letivosRestantesMes,
    itensAtivos,
    tendencias: {
      hoje: ultimosLetivos.map((d) => (porData.get(d)?.status === "ENTREGUE" ? 1 : 0)),
      semana: entreguesPorSemana,
      mes: graficoMes.map((g) => g.maximo - g.valor),
      itens: ordemCategoria.map((c) => porCategoria.find((p) => p.categoria === c)?._count ?? 0),
    },
    graficoSemana,
    graficoMes,
    proximas: entregas.filter((e) => e.data >= hoje && e.status !== "CANCELADA").slice(0, 6),
  };
}
