import "server-only";
import { rm } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { ehDataISO, hojeNaEscola, type DataISO } from "@/domain/datas";
import { lerAspectos, type OcorrenciaResumo } from "@/domain/ocorrencias";
import { registrarAuditoria } from "@/lib/auditoria";
import { db } from "@/lib/db";
import { exibirProntuario, segredosOpcionais } from "./prontuarios-service";
import { MAX_BYTES, MAX_FOTOS, PASTA_ANEXOS, salvarFoto, tipoPeloConteudo } from "./anexos";

export type ResultadoOcorrencia =
  { ok: true; mensagem?: string; id?: string } | { ok: false; erro: string };

const data = z.string().refine(ehDataISO, "Data inválida.");
const id = z.string().min(1).max(64);
const opcional = <T extends z.ZodTypeAny>(s: T) =>
  z.preprocess((v) => (v === "" || v === null ? undefined : v), s.optional());

export const schemaOcorrencia = z.object({
  data,
  entregaId: opcional(id),
  itemId: opcional(id),
  loteId: opcional(id),
  tipo: z.enum(["QUALIDADE", "QUANTIDADE", "ATRASO", "REACAO_ALERGICA", "EMBALAGEM", "OUTRO"]),
  gravidade: z.enum(["BAIXA", "MEDIA", "ALTA"]),
  texto: z.string().trim().min(3, "Descreva a ocorrência.").max(1000, "Até 1.000 caracteres."),
  quantidadeAfetada: opcional(z.coerce.number().int().min(1).max(100_000)),
});

/** Entrega do dia e os lotes baixados nela (para sugerir o lote no registro). */
export async function previaOcorrencia(entrada: unknown) {
  const dados = z.object({ data }).safeParse(entrada);
  if (!dados.success) return { entrega: null, lotes: [] };
  const entrega = await db.entrega.findUnique({
    where: { data: dados.data.data },
    include: { itemPrincipal: true, bebida: true },
  });
  if (!entrega) return { entrega: null, lotes: [] };
  const movimentos = await db.movimentacaoEstoque.findMany({
    where: { entregaId: entrega.id, tipo: "SAIDA_ENTREGA" },
    include: { lote: { select: { id: true, codigoLote: true, validade: true } } },
  });
  const lotes = new Map(
    movimentos.map((m) => [
      m.lote.id,
      { id: m.lote.id, itemId: m.itemId, codigoLote: m.lote.codigoLote, validade: m.lote.validade },
    ]),
  );
  return {
    entrega: {
      id: entrega.id,
      principal: { id: entrega.itemPrincipalId, nome: entrega.itemPrincipal.nome },
      bebida: { id: entrega.bebidaId, nome: entrega.bebida.nome },
    },
    lotes: [...lotes.values()],
  };
}

/**
 * Registra ocorrencia da equipe (com ate 3 fotos). As fotos sao validadas antes de gravar
 * qualquer coisa; se a gravacao de uma falhar, a ocorrencia e desfeita.
 */
export async function registrarOcorrencia(
  formulario: FormData,
  usuarioId: string,
): Promise<ResultadoOcorrencia> {
  const campos = Object.fromEntries(
    [...formulario.entries()].filter(([, v]) => typeof v === "string"),
  );
  const dados = schemaOcorrencia.safeParse(campos);
  if (!dados.success)
    return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const fotos = formulario
    .getAll("fotos")
    .filter(
      (f): f is File =>
        typeof f === "object" && f !== null && "arrayBuffer" in f && (f as File).size > 0,
    );
  if (fotos.length > MAX_FOTOS) return { ok: false, erro: "Envie no máximo 3 fotos." };
  for (const f of fotos) {
    if (f.size > MAX_BYTES) return { ok: false, erro: `${f.name || "Foto"} passa de 5 MB.` };
    const cabeca = new Uint8Array(await f.slice(0, 16).arrayBuffer());
    if (!tipoPeloConteudo(cabeca)) return { ok: false, erro: "Envie fotos JPEG, PNG ou WebP." };
  }

  const d = dados.data;
  if (d.itemId && !(await db.item.findUnique({ where: { id: d.itemId } }))) {
    return { ok: false, erro: "Item não encontrado." };
  }
  if (d.loteId && !(await db.lote.findUnique({ where: { id: d.loteId } }))) {
    return { ok: false, erro: "Lote não encontrado." };
  }
  const entrega = d.entregaId
    ? await db.entrega.findUnique({ where: { id: d.entregaId } })
    : await db.entrega.findUnique({ where: { data: d.data } });

  const criada = await db.ocorrencia.create({
    data: {
      origem: "EQUIPE",
      data: d.data,
      entregaId: entrega?.id ?? null,
      itemId: d.itemId ?? null,
      loteId: d.loteId ?? null,
      tipo: d.tipo,
      gravidade: d.gravidade,
      texto: d.texto,
      quantidadeAfetada: d.quantidadeAfetada ?? null,
      criadoPorId: usuarioId,
    },
  });
  for (const foto of fotos) {
    const salva = await salvarFoto(criada.id, foto);
    if ("erro" in salva) {
      await db.ocorrencia.delete({ where: { id: criada.id } });
      await rm(path.join(PASTA_ANEXOS, criada.id), { recursive: true, force: true });
      return { ok: false, erro: salva.erro };
    }
    await db.anexoOcorrencia.create({ data: { ocorrenciaId: criada.id, ...salva } });
  }
  await registrarAuditoria("ocorrencia_registrada", {
    usuarioId,
    alvo: criada.id,
    detalhes: { tipo: d.tipo, gravidade: d.gravidade, fotos: fotos.length },
  });
  return { ok: true, id: criada.id, mensagem: "Ocorrência registrada." };
}

export const schemaStatusOcorrencia = z
  .object({
    id,
    status: z.enum(["ABERTA", "EM_ANALISE", "RESOLVIDA"]),
    solucao: z.string().trim().max(1000).optional(),
  })
  .refine((o) => o.status !== "RESOLVIDA" || (o.solucao?.length ?? 0) >= 3, {
    message: "Conte o que foi feito para resolver.",
  });

export async function alterarStatusOcorrencia(
  entrada: unknown,
  usuarioId: string,
): Promise<ResultadoOcorrencia> {
  const dados = schemaStatusOcorrencia.safeParse(entrada);
  if (!dados.success)
    return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const o = await db.ocorrencia.findUnique({ where: { id: dados.data.id } });
  if (!o || o.origem !== "EQUIPE") return { ok: false, erro: "Ocorrência não encontrada." };
  await db.ocorrencia.update({
    where: { id: o.id },
    data: {
      status: dados.data.status,
      solucao: dados.data.status === "RESOLVIDA" ? dados.data.solucao : o.solucao,
    },
  });
  await registrarAuditoria("ocorrencia_status", {
    usuarioId,
    alvo: o.id,
    detalhes: { de: o.status, para: dados.data.status },
  });
  return { ok: true, mensagem: "Ocorrência atualizada." };
}

export const schemaOcultar = z.object({
  id,
  oculta: z.boolean(),
  motivo: z.string().trim().max(200).optional(),
});

/** Ocultar avaliacao de aluno (ofensiva ou spam), com motivo. Fica na auditoria. */
export async function ocultarAvaliacao(
  entrada: unknown,
  usuarioId: string,
): Promise<ResultadoOcorrencia> {
  const dados = schemaOcultar.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados inválidos." };
  const { oculta, motivo } = dados.data;
  if (oculta && (motivo?.length ?? 0) < 3) return { ok: false, erro: "Informe o motivo." };
  const o = await db.ocorrencia.findUnique({ where: { id: dados.data.id } });
  if (!o || o.origem !== "ALUNO") return { ok: false, erro: "Avaliação não encontrada." };
  await db.ocorrencia.update({
    where: { id: o.id },
    data: { oculta, motivoOcultacao: oculta ? motivo : null },
  });
  await registrarAuditoria("avaliacao_ocultada", {
    usuarioId,
    alvo: o.id,
    detalhes: { oculta, motivo, texto: o.texto, nota: o.nota },
  });
  return { ok: true, mensagem: oculta ? "Avaliação ocultada." : "Avaliação visível de novo." };
}

// Listagem ------------------------------------------------------------------------------

export interface FiltroOcorrencias {
  origem: "TODAS" | "EQUIPE" | "ALUNO";
  de: DataISO;
  ate: DataISO;
  itemId?: string;
  tipo?: string;
  gravidade?: string;
  nota?: number;
  status?: string;
}

export function lerFiltro(
  p: Record<string, string | undefined>,
  hoje: DataISO = hojeNaEscola(),
): FiltroOcorrencias {
  const inicioMes = `${hoje.slice(0, 7)}-01`;
  const de = p.de && ehDataISO(p.de) ? p.de : inicioMes;
  const ate = p.ate && ehDataISO(p.ate) ? p.ate : hoje;
  const nota = Number(p.nota);
  return {
    origem: p.origem === "EQUIPE" || p.origem === "ALUNO" ? p.origem : "TODAS",
    de: de <= ate ? de : ate,
    ate: de <= ate ? ate : de,
    itemId: p.item || undefined,
    tipo: p.tipo || undefined,
    gravidade: p.gravidade || undefined,
    nota: Number.isInteger(nota) && nota >= 1 && nota <= 5 ? nota : undefined,
    status: p.status || undefined,
  };
}

/**
 * Ocorrencias e avaliacoes do periodo, juntas, com os filtros da aba. O prontuario do
 * aluno sai completo so para admin; para os demais (operador, PDF), mascarado.
 */
export async function listarOcorrencias(
  f: FiltroOcorrencias,
  incluirOcultas = true,
  papel: "ADMIN" | "OPERADOR" = "OPERADOR",
) {
  const registros = await db.ocorrencia.findMany({
    where: {
      data: { gte: f.de, lte: f.ate },
      origem: f.origem === "TODAS" ? undefined : f.origem,
      itemId: f.itemId,
      tipo: f.tipo as never,
      gravidade: f.gravidade as never,
      nota: f.nota,
      status: f.status as never,
      oculta: incluirOcultas ? undefined : false,
    },
    orderBy: [{ data: "desc" }, { criadoEm: "desc" }],
    take: 500,
    include: {
      item: { select: { nome: true } },
      lote: { select: { id: true, codigoLote: true } },
      entrega: {
        select: { itemPrincipal: { select: { nome: true } }, bebida: { select: { nome: true } } },
      },
      anexos: { select: { id: true } },
      criadoPor: { select: { nome: true } },
    },
  });
  const s = registros.some((o) => o.prontuarioCifrado) ? segredosOpcionais() : null;
  return registros.map((o) => ({
    id: o.id,
    origem: o.origem,
    prontuario: exibirProntuario(o.prontuarioCifrado, papel, s),
    data: o.data,
    item: o.item?.nome ?? null,
    itemId: o.itemId,
    entrega: o.entrega ? `${o.entrega.itemPrincipal.nome} + ${o.entrega.bebida.nome}` : null,
    lote: o.lote ? { id: o.lote.id, codigo: o.lote.codigoLote } : null,
    tipo: o.tipo,
    gravidade: o.gravidade,
    nota: o.nota,
    aspectos: lerAspectos(o.aspectos),
    texto: o.texto,
    quantidadeAfetada: o.quantidadeAfetada,
    turma: o.turma,
    status: o.status,
    solucao: o.solucao,
    oculta: o.oculta,
    motivoOcultacao: o.motivoOcultacao,
    anexos: o.anexos.map((a) => a.id),
    criadoPor: o.criadoPor?.nome ?? null,
  }));
}

export type OcorrenciaLista = Awaited<ReturnType<typeof listarOcorrencias>>[number];

export function paraResumo(lista: OcorrenciaLista[]): OcorrenciaResumo[] {
  return lista.map((o) => ({
    origem: o.origem,
    status: o.status,
    nota: o.nota,
    item: o.item,
    oculta: o.oculta,
  }));
}
