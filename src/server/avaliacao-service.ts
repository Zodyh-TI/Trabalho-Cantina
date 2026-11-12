import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { hojeNaEscola, nomeDoDia, formatarDiaMes, somarDias, type DataISO } from "@/domain/datas";
import { ASPECTOS, diaParaAvaliar } from "@/domain/ocorrencias";
import { db } from "@/lib/db";
import { carregarCalendario, carregarConfiguracao } from "./consultas";

/** Limite de envios por pessoa (hash do IP) por dia. */
export const LIMITE_DIARIO = 3;
/** Tempo minimo entre abrir a pagina e enviar. */
export const TEMPO_MINIMO_MS = 3000;
const VALIDADE_TOKEN_MS = 2 * 60 * 60 * 1000;
export const COOKIE_AVALIACAO = "avaliacao_enviada";

function segredo(): string {
  // O pepper ja e segredo do servidor; sem ele (desenvolvimento), um valor fixo local.
  return process.env.AUTH_PEPPER || "avaliacao-desenvolvimento-local";
}

function assinar(valor: string): string {
  return createHmac("sha256", segredo()).update(valor).digest("base64url");
}

/** Token do formulario: quando a pagina foi aberta, assinado (nao da para adiantar). */
export function gerarToken(agora = Date.now()): string {
  return `${agora}.${assinar(`abertura|${agora}`)}`;
}

export function conferirToken(token: string, agora = Date.now()): "ok" | "rapido" | "invalido" {
  const [ts, assinatura] = token.split(".");
  const quando = Number(ts);
  if (!Number.isFinite(quando) || !assinatura) return "invalido";
  const esperado = Buffer.from(assinar(`abertura|${quando}`));
  const recebido = Buffer.from(assinatura);
  if (esperado.length !== recebido.length || !timingSafeEqual(esperado, recebido))
    return "invalido";
  if (agora - quando > VALIDADE_TOKEN_MS || quando > agora) return "invalido";
  return agora - quando < TEMPO_MINIMO_MS ? "rapido" : "ok";
}

/** Hash do IP com sal diario: so serve para o limite de envio; o IP nunca e gravado. */
export function hashIp(ip: string, dia: DataISO): string {
  return createHmac("sha256", `${segredo()}|${dia}`).update(ip).digest("hex");
}

export interface LancheAvaliado {
  entregaId: string;
  data: DataISO;
  itemId: string;
  texto: string;
}

/** O lanche que aparece na pagina: o de hoje, ou o do ultimo dia letivo (ate 3). */
export async function lancheParaAvaliar(
  hoje: DataISO = hojeNaEscola(),
): Promise<LancheAvaliado | null> {
  const inicio = somarDias(hoje, -60);
  const [calendario, entregas] = await Promise.all([
    carregarCalendario(inicio, hoje),
    db.entrega.findMany({
      where: { data: { gte: inicio, lte: hoje }, status: { not: "CANCELADA" } },
      include: { itemPrincipal: true, bebida: true },
    }),
  ]);
  const dia = diaParaAvaliar(hoje, calendario, new Set(entregas.map((e) => e.data)));
  const e = dia ? entregas.find((x) => x.data === dia) : undefined;
  if (!e) return null;
  return {
    entregaId: e.id,
    data: e.data,
    itemId: e.itemPrincipalId,
    texto: `${e.itemPrincipal.nome} e ${e.bebida.nome} · ${nomeDoDia(e.data)}, ${formatarDiaMes(e.data)}`,
  };
}

export const schemaAvaliacao = z.object({
  token: z.string().min(10).max(200),
  entregaId: z.string().min(1).max(64),
  nota: z.coerce.number().int().min(1, "Escolha uma nota.").max(5),
  aspectos: z.array(z.enum(ASPECTOS)).max(ASPECTOS.length).default([]),
  comentario: z.string().trim().max(500, "Comentário com até 500 caracteres.").default(""),
  turma: z.string().trim().max(30).default(""),
  /** Campo isca: invisivel para pessoas; robo que preenche e descartado. */
  site: z.string().max(200).default(""),
});

export type ResultadoAvaliacao =
  { ok: true; entregaId: string } | { ok: false; erro: string; silencioso?: boolean };

/**
 * Grava a avaliacao anonima como Ocorrencia de origem ALUNO. Anti-abuso: honeypot, tempo
 * minimo, limite por hash de IP por dia e cookie da entrega ja avaliada. Apaga os hashes
 * com mais de 30 dias a cada envio.
 */
export async function enviarAvaliacao(
  entrada: unknown,
  contexto: { ip: string; cookieEnviada: string | undefined; agora?: Date },
): Promise<ResultadoAvaliacao> {
  const dados = schemaAvaliacao.safeParse(entrada);
  if (!dados.success)
    return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const a = dados.data;
  const agora = contexto.agora ?? new Date();
  const hoje = hojeNaEscola(agora);

  // Robo: finge sucesso e nao grava nada.
  if (a.site) return { ok: false, erro: "", silencioso: true };
  const token = conferirToken(a.token, agora.getTime());
  if (token === "invalido")
    return { ok: false, erro: "A página expirou. Recarregue e tente de novo." };
  if (token === "rapido") return { ok: false, erro: "Espere alguns segundos e envie de novo." };

  const lanche = await lancheParaAvaliar(hoje);
  if (!lanche || lanche.entregaId !== a.entregaId) {
    return { ok: false, erro: "Este lanche não está mais aberto para avaliação." };
  }
  if (contexto.cookieEnviada === lanche.entregaId) {
    return { ok: false, erro: "Você já avaliou este lanche." };
  }

  const ipHash = hashIp(contexto.ip, hoje);
  const inicioDia = new Date(agora.getTime() - 24 * 60 * 60 * 1000);
  const enviados = await db.ocorrencia.count({
    where: { origem: "ALUNO", ipHash, criadoEm: { gte: inicioDia } },
  });
  if (enviados >= LIMITE_DIARIO) {
    return { ok: false, erro: "Limite de avaliações de hoje atingido neste aparelho." };
  }

  const config = await carregarConfiguracao();
  const turma = a.turma && config.turmas.includes(a.turma) ? a.turma : null;
  await db.ocorrencia.create({
    data: {
      origem: "ALUNO",
      data: lanche.data,
      entregaId: lanche.entregaId,
      itemId: lanche.itemId,
      nota: a.nota,
      aspectos: JSON.stringify([...new Set(a.aspectos)]),
      texto: a.comentario,
      turma,
      ipHash,
      // O mesmo relogio do limite diario e da limpeza de 30 dias.
      criadoEm: agora,
    },
  });
  // LGPD: o hash so serve ao limite diario; depois de 30 dias e apagado.
  await db.ocorrencia.updateMany({
    where: {
      origem: "ALUNO",
      ipHash: { not: null },
      criadoEm: { lt: new Date(agora.getTime() - 30 * 24 * 60 * 60 * 1000) },
    },
    data: { ipHash: null },
  });
  return { ok: true, entregaId: lanche.entregaId };
}

/** Segundos ate o fim do dia (validade do cookie de avaliacao enviada). */
export function segundosAteFimDoDia(agora = new Date()): number {
  const local = new Date(agora.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  const fim = new Date(local);
  fim.setHours(23, 59, 59, 999);
  return Math.max(60, Math.round((fim.getTime() - local.getTime()) / 1000));
}
