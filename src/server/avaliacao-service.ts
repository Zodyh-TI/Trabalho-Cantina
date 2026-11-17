import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { hojeNaEscola, nomeDoDia, formatarDiaMes, somarDias, type DataISO } from "@/domain/datas";
import { ASPECTOS, diaParaAvaliar } from "@/domain/ocorrencias";
import { ERRO_PRONTUARIO, validarProntuario } from "@/domain/prontuario";
import { db } from "@/lib/db";
import { cifrarProntuario, hashProntuario } from "@/lib/prontuario-cripto";
import { carregarCalendario, carregarConfiguracao } from "./consultas";
import { padraoAtual, prontuarioAutorizado, segredos } from "./prontuarios-service";

/**
 * Limite contra rajadas: envios por hash de IP por minuto. Nao ha limite diario por IP:
 * todos os alunos usam o mesmo Wi-Fi da escola. O limite por aluno e o prontuario.
 */
export const LIMITE_RAJADA = 30;
const JANELA_RAJADA_MS = 60 * 1000;
/** Tempo minimo entre abrir a pagina e enviar. */
export const TEMPO_MINIMO_MS = 3000;
const VALIDADE_TOKEN_MS = 2 * 60 * 60 * 1000;
const TRINTA_DIAS_MS = 30 * 24 * 60 * 60 * 1000;

export const ERRO_JA_AVALIOU = "Este prontuário já enviou uma avaliação hoje.";
export const ERRO_FORA_DA_LISTA = "Prontuário não encontrado na lista da escola.";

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

/** Hash do IP com sal diario: so serve para o limite de rajadas; o IP nunca e gravado. */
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
  prontuario: z.string().max(40).default(""),
  nota: z.coerce.number().int().min(1, "Escolha uma nota.").max(5),
  aspectos: z.array(z.enum(ASPECTOS)).max(ASPECTOS.length).default([]),
  comentario: z.string().trim().max(500, "Comentário com até 500 caracteres.").default(""),
  turma: z.string().trim().max(30).default(""),
  /** Campo isca: invisivel para pessoas; robo que preenche e descartado. */
  site: z.string().max(200).default(""),
});

export type ResultadoAvaliacao =
  { ok: true; entregaId: string } | { ok: false; erro: string; silencioso?: boolean };

function ehViolacaoDeUnicidade(erro: unknown): boolean {
  return (
    typeof erro === "object" &&
    erro !== null &&
    "code" in erro &&
    (erro as { code?: unknown }).code === "P2002"
  );
}

/**
 * Grava a avaliacao como Ocorrencia de origem ALUNO, com o prontuario do aluno (uma
 * avaliacao por prontuario por dia civil em America/Sao_Paulo, garantida pelo indice
 * unico prontuarioHash + dataEnvio). O prontuario nunca e gravado em texto: so o HMAC
 * (para a unicidade) e a cifra AES-256-GCM (para a coordenacao). Anti-abuso: honeypot,
 * tempo minimo, Origin (na action) e limite de 30 envios por minuto por IP.
 */
export async function enviarAvaliacao(
  entrada: unknown,
  contexto: { ip: string; agora?: Date },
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

  const prontuario = validarProntuario(a.prontuario, await padraoAtual());
  if (!prontuario) return { ok: false, erro: ERRO_PRONTUARIO };

  const lanche = await lancheParaAvaliar(hoje);
  if (!lanche || lanche.entregaId !== a.entregaId) {
    return { ok: false, erro: "Este lanche não está mais aberto para avaliação." };
  }

  const s = segredos();
  const prontuarioHash = hashProntuario(prontuario, s);
  if (!(await prontuarioAutorizado(prontuarioHash))) {
    return { ok: false, erro: ERRO_FORA_DA_LISTA };
  }

  const ipHash = hashIp(contexto.ip, hoje);
  const recentes = await db.ocorrencia.count({
    where: {
      origem: "ALUNO",
      ipHash,
      criadoEm: { gte: new Date(agora.getTime() - JANELA_RAJADA_MS) },
    },
  });
  if (recentes >= LIMITE_RAJADA) {
    return { ok: false, erro: "Muitos envios seguidos. Tente de novo em um minuto." };
  }

  const jaEnviou = await db.ocorrencia.findFirst({
    where: { prontuarioHash, dataEnvio: hoje },
    select: { id: true },
  });
  if (jaEnviou) return { ok: false, erro: ERRO_JA_AVALIOU };

  const config = await carregarConfiguracao();
  const turma = a.turma && config.turmas.includes(a.turma) ? a.turma : null;
  try {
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
        prontuarioHash,
        prontuarioCifrado: cifrarProntuario(prontuario, s),
        dataEnvio: hoje,
        // O mesmo relogio do limite de rajadas e da limpeza de 30 dias.
        criadoEm: agora,
      },
    });
  } catch (erro) {
    // Dois envios simultaneos do mesmo prontuario: o indice unico decide.
    if (ehViolacaoDeUnicidade(erro)) return { ok: false, erro: ERRO_JA_AVALIOU };
    throw erro;
  }
  // LGPD: os hashes (IP e prontuario) so servem aos limites; depois de 30 dias sao apagados.
  await db.ocorrencia.updateMany({
    where: {
      origem: "ALUNO",
      OR: [{ ipHash: { not: null } }, { prontuarioHash: { not: null } }],
      criadoEm: { lt: new Date(agora.getTime() - TRINTA_DIAS_MS) },
    },
    data: { ipHash: null, prontuarioHash: null },
  });
  return { ok: true, entregaId: lanche.entregaId };
}
