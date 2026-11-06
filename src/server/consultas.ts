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
import { db } from "@/lib/db";

export type StatusEntrega = "PLANEJADA" | "ENTREGUE" | "CANCELADA";

export interface EntregaRegistrada extends EntregaPlano {
  id: string;
  status: StatusEntrega;
  observacao: string | null;
}

export async function carregarItens(opcoes: { incluirInativos?: boolean } = {}) {
  const itens = await db.item.findMany({
    where: opcoes.incluirInativos ? undefined : { ativo: true },
    orderBy: [{ categoria: "asc" }, { nome: "asc" }],
  });
  return itens satisfies ItemCardapio[];
}

export async function carregarCalendario(inicio: DataISO, fim: DataISO): Promise<Calendario> {
  const dias = await db.diaLetivo.findMany({ where: { data: { gte: inicio, lte: fim } } });
  return Object.fromEntries(dias.map((d) => [d.data, d.letivo]));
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
