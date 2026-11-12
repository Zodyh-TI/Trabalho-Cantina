import "server-only";
import { z } from "zod";
import { META_PADRAO } from "@/domain/ano-letivo";
import { ehDataISO } from "@/domain/datas";
import { registrarAuditoria } from "@/lib/auditoria";
import { db } from "@/lib/db";
import type { Resultado } from "./cadastros-service";

const data = z.string().refine(ehDataISO, "Data inválida.");

export const schemaAnoLetivo = z
  .object({
    inicio: data,
    fim: data,
    metaDias: z.number().int().min(1, "Meta mínima: 1 dia.").max(366).default(META_PADRAO),
  })
  .refine((a) => a.fim > a.inicio, { message: "O fim precisa ser depois do início." })
  .refine((a) => Number(a.fim.slice(0, 4)) - Number(a.inicio.slice(0, 4)) <= 1, {
    message: "O ano letivo não pode passar de dois anos civis.",
  });

/** Define o ano letivo (identificado pelo ano do inicio) e o deixa como unico ativo. */
export async function salvarAnoLetivo(entrada: unknown, usuarioId: string): Promise<Resultado> {
  const dados = schemaAnoLetivo.safeParse(entrada);
  if (!dados.success)
    return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const { inicio, fim, metaDias } = dados.data;
  const ano = Number(inicio.slice(0, 4));
  await db.$transaction([
    db.anoLetivo.updateMany({ where: { ativo: true, NOT: { ano } }, data: { ativo: false } }),
    db.anoLetivo.upsert({
      where: { ano },
      update: { inicio, fim, metaDias, ativo: true },
      create: { ano, inicio, fim, metaDias, ativo: true },
    }),
  ]);
  await registrarAuditoria("configuracao_alterada", {
    usuarioId,
    alvo: "ano_letivo",
    detalhes: { inicio, fim, metaDias },
  });
  return { ok: true, mensagem: "Ano letivo salvo." };
}

const inteiro = (min: number, max: number) => z.number().int().min(min).max(max);

export const schemaConfiguracao = z
  .object({
    nomeEscola: z.string().trim().min(2, "Informe o nome da escola.").max(120),
    alunosAtendidosPorDia: inteiro(1, 10_000),
    diasAvisoValidade: inteiro(1, 180),
    diasAvisoCritico: inteiro(1, 60),
    antecedenciaPedidoDias: inteiro(1, 120),
    janelaMediaDiasLetivos: inteiro(5, 200),
    coberturaSugestaoDiasLetivos: inteiro(5, 200),
    turmas: z.array(z.string().trim().min(1).max(30)).max(60),
  })
  .refine((c) => c.diasAvisoCritico < c.diasAvisoValidade, {
    message: "O prazo crítico precisa ser menor que o prazo de aviso de validade.",
  });

/** Configuracoes gerais (so admin): escola, alunos por dia, prazos de estoque e turmas. */
export async function salvarConfiguracoes(entrada: unknown, usuarioId: string): Promise<Resultado> {
  const dados = schemaConfiguracao.safeParse(entrada);
  if (!dados.success)
    return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const turmas = [...new Set(dados.data.turmas)];
  const valores = { ...dados.data, turmas: JSON.stringify(turmas) };
  await db.configuracao.upsert({
    where: { id: 1 },
    update: valores,
    create: { id: 1, ...valores },
  });
  await registrarAuditoria("configuracao_alterada", {
    usuarioId,
    alvo: "geral",
    detalhes: { ...dados.data, turmas },
  });
  return { ok: true, mensagem: "Configurações salvas." };
}
