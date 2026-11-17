import "server-only";
import { z } from "zod";
import {
  PADRAO_PRONTUARIO,
  lerListaProntuarios,
  mascararProntuario,
  padraoValido,
} from "@/domain/prontuario";
import { registrarAuditoria } from "@/lib/auditoria";
import { db } from "@/lib/db";
import {
  decifrarProntuario,
  hashProntuario,
  segredosDoAmbiente,
  type SegredosProntuario,
} from "@/lib/prontuario-cripto";

type Resultado = { ok: true; mensagem: string } | { ok: false; erro: string };

/** Segredos do servidor (PRONTUARIO_PEPPER e PRONTUARIO_KEY); erro claro se faltarem. */
export function segredos(): SegredosProntuario {
  return segredosDoAmbiente(process.env);
}

/** Expressao do prontuario em Configuracoes (padrao do IFSP se nao houver). */
export async function padraoAtual(): Promise<string> {
  const c = await db.configuracao.findUnique({
    where: { id: 1 },
    select: { padraoProntuario: true },
  });
  return c?.padraoProntuario && padraoValido(c.padraoProntuario)
    ? c.padraoProntuario
    : PADRAO_PRONTUARIO;
}

export async function totalListaProntuarios(): Promise<number> {
  return db.prontuarioAutorizado.count();
}

/** Com lista importada, so prontuarios dela; sem lista, qualquer um em formato valido. */
export async function prontuarioAutorizado(hash: string): Promise<boolean> {
  if ((await totalListaProntuarios()) === 0) return true;
  return (await db.prontuarioAutorizado.findUnique({ where: { hash } })) !== null;
}

export const schemaPadrao = z.object({ padrao: z.string().trim().min(1).max(200) });

export async function salvarPadraoProntuario(
  entrada: unknown,
  usuarioId: string,
): Promise<Resultado> {
  const dados = schemaPadrao.safeParse(entrada);
  if (!dados.success || !padraoValido(dados.data.padrao)) {
    return { ok: false, erro: "Expressão inválida." };
  }
  await db.configuracao.upsert({
    where: { id: 1 },
    update: { padraoProntuario: dados.data.padrao },
    create: { id: 1, padraoProntuario: dados.data.padrao },
  });
  await registrarAuditoria("configuracao_alterada", {
    usuarioId,
    alvo: "padraoProntuario",
    detalhes: { padrao: dados.data.padrao },
  });
  return { ok: true, mensagem: "Formato do prontuário salvo." };
}

const TAMANHO_MAXIMO_CSV = 512 * 1024;

/**
 * Importa a lista de prontuarios (CSV de uma coluna) e substitui a anterior. Grava so o
 * hash de cada prontuario: a lista nunca fica em texto puro no banco.
 */
export async function importarProntuarios(
  formulario: FormData,
  usuarioId: string,
): Promise<Resultado> {
  const arquivo = formulario.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return { ok: false, erro: "Escolha um arquivo CSV." };
  }
  if (arquivo.size > TAMANHO_MAXIMO_CSV) {
    return { ok: false, erro: "Arquivo acima de 512 KB." };
  }
  const { validos, recusadas } = lerListaProntuarios(await arquivo.text(), await padraoAtual());
  if (validos.length === 0) {
    return { ok: false, erro: "Nenhum prontuário válido no arquivo." };
  }
  const s = segredos();
  const hashes = [...new Set(validos.map((p) => hashProntuario(p, s)))];
  await db.$transaction(async (tx) => {
    await tx.prontuarioAutorizado.deleteMany();
    await tx.prontuarioAutorizado.createMany({ data: hashes.map((hash) => ({ hash })) });
  });
  await registrarAuditoria("configuracao_alterada", {
    usuarioId,
    alvo: "listaProntuarios",
    detalhes: { importados: hashes.length, recusadas },
  });
  return {
    ok: true,
    mensagem: `${hashes.length} ${hashes.length === 1 ? "prontuário importado" : "prontuários importados"}.${recusadas ? ` ${recusadas} ${recusadas === 1 ? "linha recusada" : "linhas recusadas"}.` : ""}`,
  };
}

export async function limparListaProntuarios(usuarioId: string): Promise<Resultado> {
  const { count } = await db.prontuarioAutorizado.deleteMany();
  await registrarAuditoria("configuracao_alterada", {
    usuarioId,
    alvo: "listaProntuarios",
    detalhes: { removidos: count },
  });
  return { ok: true, mensagem: "Lista removida. Qualquer prontuário válido pode avaliar." };
}

/**
 * Prontuario para exibir: admin ve completo; operador ve mascarado (CJ30•••45).
 * null quando a avaliacao e anonima (antiga) ou o prontuario ja foi apagado.
 */
export function exibirProntuario(
  cifrado: string | null,
  papel: string,
  s: SegredosProntuario | null,
): string | null {
  if (!cifrado || !s) return null;
  const prontuario = decifrarProntuario(cifrado, s);
  if (!prontuario) return null;
  return papel === "ADMIN" ? prontuario : mascararProntuario(prontuario);
}

/** Segredos se configurados; null sem eles (a lista mostra as avaliacoes sem prontuario). */
export function segredosOpcionais(): SegredosProntuario | null {
  try {
    return segredos();
  } catch {
    return null;
  }
}

const UM_ANO_MS = 365 * 24 * 60 * 60 * 1000;

/**
 * Retencao (LGPD): apaga o prontuario cifrado das avaliacoes com mais de 1 ano letivo
 * (365 dias). Roda a cada login de admin. O hash, que so serve a regra de um envio por
 * dia, e apagado depois de 30 dias junto com o hash do IP (avaliacao-service).
 */
export async function apagarProntuariosAntigos(agora: Date = new Date()): Promise<number> {
  const { count } = await db.ocorrencia.updateMany({
    where: {
      origem: "ALUNO",
      prontuarioCifrado: { not: null },
      criadoEm: { lt: new Date(agora.getTime() - UM_ANO_MS) },
    },
    data: { prontuarioCifrado: null },
  });
  return count;
}
