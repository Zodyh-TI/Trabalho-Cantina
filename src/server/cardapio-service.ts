import "server-only";
import { z } from "zod";
import {
  diasUteisDaSemana,
  ehDataISO,
  formatarDiaMes,
  hojeNaEscola,
  inicioDaSemana,
  nomeDoDia,
  somarDias,
  type DataISO,
} from "@/domain/datas";
import { ehLetivo, validarSemana, type EntregaPlano, type Violacao } from "@/domain/menu-rules";
import { registrarAuditoria } from "@/lib/auditoria";
import { db } from "@/lib/db";
import { carregarCalendario, carregarConfiguracao, carregarOpcoesRegras } from "./consultas";
import { EntregaAlterada, MENSAGEM_ENTREGA_ALTERADA } from "./entrega-service";
import { baixarEntrega, estornarEntrega } from "./estoque-service";

const data = z.string().refine(ehDataISO, "Data inválida.");
const id = z.string().min(1).max(64);

export const schemaSemana = z.object({
  segunda: data,
  dias: z.array(z.object({ data, itemPrincipalId: id.nullable(), bebidaId: id.nullable() })).max(7),
});

export type EntradaSemana = z.infer<typeof schemaSemana>;

export type ResultadoSalvar =
  { ok: true; salvas: number } | { ok: false; erro: string; violacoes?: Violacao[] };

/**
 * Grava o cardapio de uma semana inteira. O servidor e a fonte da verdade:
 * nada e gravado se validarSemana retornar qualquer violacao.
 */
export async function salvarSemana(entrada: unknown, usuarioId: string): Promise<ResultadoSalvar> {
  const dados = schemaSemana.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados inválidos." };

  const segunda = inicioDaSemana(dados.data.segunda);
  const domingo = somarDias(segunda, 6);
  if (dados.data.dias.some((d) => d.data < segunda || d.data > domingo)) {
    return { ok: false, erro: "Todas as entregas precisam estar na mesma semana." };
  }

  const ids = [
    ...new Set(
      dados.data.dias
        .flatMap((d) => [d.itemPrincipalId, d.bebidaId])
        .filter((x): x is string => !!x),
    ),
  ];
  const itens = await db.item.findMany({ where: { id: { in: ids } } });
  const porId = new Map(itens.map((i) => [i.id, i]));
  if (itens.length !== ids.length) return { ok: false, erro: "Item não encontrado." };
  const inativo = itens.find((i) => !i.ativo);
  if (inativo) return { ok: false, erro: `${inativo.nome} está inativo.` };

  const plano: EntregaPlano[] = dados.data.dias.map((d) => ({
    data: d.data,
    itemPrincipal: d.itemPrincipalId ? porId.get(d.itemPrincipalId)! : null,
    bebida: d.bebidaId ? porId.get(d.bebidaId)! : null,
  }));

  const [calendario, opcoes] = await Promise.all([
    carregarCalendario(segunda, domingo),
    carregarOpcoesRegras(),
  ]);
  // Semana sem nenhum dia letivo: nada a salvar, mas plano vazio nao passa como valido.
  if (plano.length === 0 && diasUteisDaSemana(segunda).some((d) => ehLetivo(d, calendario))) {
    return { ok: false, erro: "Preencha os dias letivos antes de salvar." };
  }
  const violacoes = validarSemana(plano, calendario, opcoes);
  if (violacoes.length > 0) {
    return { ok: false, erro: violacoes[0].mensagem, violacoes };
  }

  const existentes = await db.entrega.findMany({
    where: { data: { gte: segunda, lte: domingo } },
  });
  const datasNovas = new Set(plano.map((p) => p.data));
  const alteracoes: Array<{ data: DataISO; antes?: string; depois: string }> = [];

  await db.$transaction(async (tx) => {
    for (const antiga of existentes) {
      if (!datasNovas.has(antiga.data)) await tx.entrega.delete({ where: { id: antiga.id } });
    }
    for (const p of plano) {
      const antes = existentes.find((e) => e.data === p.data);
      const itemPrincipalId = p.itemPrincipal!.id;
      const bebidaId = p.bebida!.id;
      if (antes && antes.itemPrincipalId === itemPrincipalId && antes.bebidaId === bebidaId)
        continue;
      alteracoes.push({
        data: p.data,
        antes: antes ? `${antes.itemPrincipalId}+${antes.bebidaId}` : undefined,
        depois: `${itemPrincipalId}+${bebidaId}`,
      });
      await tx.entrega.upsert({
        where: { data: p.data },
        update: { itemPrincipalId, bebidaId },
        create: { data: p.data, itemPrincipalId, bebidaId, criadoPorId: usuarioId },
      });
    }
  });

  await registrarAuditoria("cardapio_salvo", {
    usuarioId,
    alvo: segunda,
    detalhes: { alteracoes },
  });
  return { ok: true, salvas: plano.length };
}

export const schemaStatus = z.object({
  data,
  status: z.enum(["PLANEJADA", "ENTREGUE", "CANCELADA"]),
  observacao: z.string().trim().max(200).optional(),
  /** Alunos atendidos nesta entrega (padrao: Configuracao.alunosAtendidosPorDia). */
  quantidade: z.number().int().min(1).max(10_000).optional(),
});

export type ResultadoStatus =
  { ok: true } | { ok: false; erro: string; faltaEstoque?: { itemId: string; nome: string } };

class SemEstoque extends Error {
  constructor(public resultado: ResultadoStatus) {
    super("sem estoque");
  }
}

/** Marca uma entrega como planejada, entregue ou cancelada. */
export async function alterarStatus(
  entrada: unknown,
  usuarioId: string,
  hoje: DataISO = hojeNaEscola(),
): Promise<ResultadoStatus> {
  const dados = schemaStatus.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados inválidos." };
  const { status, observacao } = dados.data;

  const entrega = await db.entrega.findUnique({ where: { data: dados.data.data } });
  if (!entrega) return { ok: false, erro: "Não há entrega nesse dia." };
  if (status === "ENTREGUE" && entrega.data > hoje) {
    return {
      ok: false,
      erro: `A entrega de ${nomeDoDia(entrega.data)} (${formatarDiaMes(entrega.data)}) ainda não aconteceu.`,
    };
  }

  // Estoque: marcar "Entregue" baixa o principal e a bebida (FEFO); sair de "Entregue"
  // estorna nos mesmos lotes. Mudar a quantidade de uma entrega ja entregue refaz a baixa.
  const quantidade =
    dados.data.quantidade ??
    entrega.quantidade ??
    (await carregarConfiguracao()).alunosAtendidosPorDia;
  const eraEntregue = entrega.status === "ENTREGUE";
  const ficaEntregue = status === "ENTREGUE";
  const refazer =
    eraEntregue &&
    ficaEntregue &&
    dados.data.quantidade !== undefined &&
    dados.data.quantidade !== entrega.quantidade;
  try {
    await db.$transaction(async (tx) => {
      // Trava otimista: se outra pessoa (ou um clique duplo) mudou a entrega depois da
      // leitura acima, nada e gravado. No PostgreSQL esta linha tambem trava a entrega ate o
      // fim da transacao, entao a segunda requisicao espera e nao baixa o estoque de novo.
      const travada = await tx.entrega.updateMany({
        where: { id: entrega.id, atualizadoEm: entrega.atualizadoEm },
        data: { atualizadoEm: new Date() },
      });
      if (travada.count === 0) throw new EntregaAlterada();
      if (eraEntregue && (!ficaEntregue || refazer)) await estornarEntrega(tx, entrega, usuarioId);
      if (ficaEntregue && (!eraEntregue || refazer)) {
        const baixa = await baixarEntrega(tx, entrega, quantidade, usuarioId);
        if (!baixa.ok) throw new SemEstoque(baixa);
      }
      await tx.entrega.update({
        where: { id: entrega.id },
        data: {
          status,
          observacao: observacao || null,
          quantidade: dados.data.quantidade ?? entrega.quantidade,
          // Quantidade realmente entregue: a planejada ao marcar "Entregue" por aqui
          // (o modal "Registrar entrega" grava valores proprios); some ao desmarcar.
          ...(ficaEntregue
            ? !eraEntregue || refazer
              ? { quantidadePrincipal: quantidade, quantidadeBebida: quantidade }
              : {}
            : { quantidadePrincipal: null, quantidadeBebida: null }),
        },
      });
    });
  } catch (erro) {
    if (erro instanceof SemEstoque) return erro.resultado;
    if (erro instanceof EntregaAlterada) return { ok: false, erro: MENSAGEM_ENTREGA_ALTERADA };
    throw erro;
  }
  await registrarAuditoria("entrega_status", {
    usuarioId,
    alvo: entrega.data,
    detalhes: { de: entrega.status, para: status, quantidade },
  });
  return { ok: true };
}
