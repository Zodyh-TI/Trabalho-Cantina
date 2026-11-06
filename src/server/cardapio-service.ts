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
import { carregarCalendario, carregarOpcoesRegras } from "./consultas";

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
});

export type ResultadoStatus = { ok: true } | { ok: false; erro: string };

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

  await db.entrega.update({
    where: { id: entrega.id },
    data: { status, observacao: observacao || null },
  });
  await registrarAuditoria("entrega_status", {
    usuarioId,
    alvo: entrega.data,
    detalhes: { de: entrega.status, para: status },
  });
  return { ok: true };
}
