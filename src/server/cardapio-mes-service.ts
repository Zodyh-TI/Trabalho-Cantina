import "server-only";
import { z } from "zod";
import { diaEditavel, doMes, semanasDoMes } from "@/domain/cardapio-mes";
import { ehDataISO, somarDias } from "@/domain/datas";
import { validarSemana, type EntregaPlano, type Violacao } from "@/domain/menu-rules";
import { registrarAuditoria } from "@/lib/auditoria";
import { db } from "@/lib/db";
import { carregarCalendario, carregarOpcoesRegras } from "./consultas";

const data = z.string().refine(ehDataISO, "Data inválida.");
const id = z.string().min(1).max(64);

export const schemaMes = z.object({
  ano: z.number().int().min(2000).max(2100),
  mes: z.number().int().min(1).max(12),
  dias: z
    .array(z.object({ data, itemPrincipalId: id.nullable(), bebidaId: id.nullable() }))
    .max(31),
});

export type ResultadoMes =
  { ok: true; salvas: number } | { ok: false; erro: string; violacoes?: Violacao[] };

/**
 * Grava o cardapio do mes inteiro em uma transacao unica, so se todas as semanas forem
 * validas (com os dias do mes vizinho contando para a R4). Dias entregues nao mudam.
 * Dia editavel do mes que nao veio na lista e removido (botao "Limpar mes").
 */
export async function salvarMes(entrada: unknown, usuarioId: string): Promise<ResultadoMes> {
  const dados = schemaMes.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados inválidos." };
  const { ano, mes, dias } = dados.data;

  const primeiro = `${ano}-${String(mes).padStart(2, "0")}-01`;
  const inicio = somarDias(primeiro, -7);
  const fim = somarDias(primeiro, 45);
  const calendario = await carregarCalendario(inicio, fim);
  const semanas = semanasDoMes(ano, mes, calendario);
  if (semanas.length === 0) return { ok: false, erro: "Este mês não tem dias letivos." };
  const de = semanas[0].segunda;
  const ate = somarDias(semanas[semanas.length - 1].segunda, 6);

  const existentes = await db.entrega.findMany({ where: { data: { gte: de, lte: ate } } });
  const entregues = new Set(existentes.filter((e) => e.status === "ENTREGUE").map((e) => e.data));
  const editavel = (d: string) => diaEditavel(d, ano, mes, calendario, entregues);

  if (new Set(dias.map((d) => d.data)).size !== dias.length) {
    return { ok: false, erro: "Há dias repetidos." };
  }
  const fora = dias.find((d) => !editavel(d.data));
  if (fora) {
    return {
      ok: false,
      erro: doMes(fora.data, ano, mes)
        ? "Dia não letivo ou já entregue não pode ser alterado pela visão mensal."
        : "Só os dias do próprio mês podem ser alterados.",
    };
  }

  const ids = [
    ...new Set(
      [
        ...dias.flatMap((d) => [d.itemPrincipalId, d.bebidaId]),
        ...existentes.flatMap((e) => [e.itemPrincipalId, e.bebidaId]),
      ].filter((x): x is string => !!x),
    ),
  ];
  const itens = await db.item.findMany({ where: { id: { in: ids } } });
  const porId = new Map(itens.map((i) => [i.id, i]));
  const novosIds = new Set(dias.flatMap((d) => [d.itemPrincipalId, d.bebidaId]).filter(Boolean));
  if ([...novosIds].some((i) => !porId.has(i!))) return { ok: false, erro: "Item não encontrado." };

  // O plano de cada semana: dias do mes vizinho e entregues (do banco) + os enviados.
  const enviados = new Map(dias.map((d) => [d.data, d]));
  const plano: EntregaPlano[] = [];
  for (const e of existentes) {
    if (editavel(e.data)) continue;
    plano.push({
      data: e.data,
      itemPrincipal: porId.get(e.itemPrincipalId)!,
      bebida: porId.get(e.bebidaId)!,
    });
  }
  for (const d of dias) {
    plano.push({
      data: d.data,
      itemPrincipal: d.itemPrincipalId ? porId.get(d.itemPrincipalId)! : null,
      bebida: d.bebidaId ? porId.get(d.bebidaId)! : null,
    });
  }
  // Item inativo so pode ficar se ja estava salvo naquele dia.
  for (const d of dias) {
    for (const campo of [d.itemPrincipalId, d.bebidaId]) {
      const item = campo ? porId.get(campo) : undefined;
      const antes = existentes.find((e) => e.data === d.data);
      if (
        item &&
        !item.ativo &&
        antes?.itemPrincipalId !== item.id &&
        antes?.bebidaId !== item.id
      ) {
        return { ok: false, erro: `${item.nome} está inativo.` };
      }
    }
  }

  const opcoes = await carregarOpcoesRegras();
  const violacoes: Violacao[] = [];
  for (const semana of semanas) {
    const daSemana = plano.filter((p) => semana.dias.includes(p.data));
    violacoes.push(
      ...validarSemana(daSemana, calendario, opcoes).filter(
        (v) => !v.pendente || doMes(v.data, ano, mes),
      ),
    );
  }
  // Dia vazio e permitido ("Limpar mes" remove); dia enviado pela metade nao.
  const bloqueantes = violacoes.filter((v) => !v.pendente || enviados.has(v.data));
  if (bloqueantes.length > 0) {
    return { ok: false, erro: bloqueantes[0].mensagem, violacoes: bloqueantes };
  }

  const remover = existentes.filter((e) => editavel(e.data) && !enviados.has(e.data));
  let salvas = 0;
  await db.$transaction(async (tx) => {
    for (const e of remover) await tx.entrega.delete({ where: { id: e.id } });
    for (const d of dias) {
      if (!d.itemPrincipalId || !d.bebidaId) continue;
      const antes = existentes.find((e) => e.data === d.data);
      salvas += 1;
      if (antes && antes.itemPrincipalId === d.itemPrincipalId && antes.bebidaId === d.bebidaId)
        continue;
      await tx.entrega.upsert({
        where: { data: d.data },
        update: { itemPrincipalId: d.itemPrincipalId, bebidaId: d.bebidaId, status: "PLANEJADA" },
        create: {
          data: d.data,
          itemPrincipalId: d.itemPrincipalId,
          bebidaId: d.bebidaId,
          criadoPorId: usuarioId,
        },
      });
    }
  });

  await registrarAuditoria("cardapio_salvo", {
    usuarioId,
    alvo: `${ano}-${String(mes).padStart(2, "0")}`,
    detalhes: { dias: salvas, removidos: remover.map((e) => e.data) },
  });
  return { ok: true, salvas };
}
