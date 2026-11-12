import "server-only";
import { z } from "zod";
import { ehDataISO, ehFimDeSemana, formatarDiaMes, nomeDoDia } from "@/domain/datas";
import { hashSenha, verificarSenha } from "@/lib/auth";
import { registrarAuditoria } from "@/lib/auditoria";
import { db } from "@/lib/db";
import { problemaNaSenhaNova } from "@/lib/senha";

export type Resultado = { ok: true; mensagem?: string } | { ok: false; erro: string };

const id = z.string().min(1).max(64);

// Itens -----------------------------------------------------------------------

export const schemaItem = z.object({
  id,
  nome: z.string().trim().min(2, "O nome precisa de pelo menos 2 caracteres.").max(60).optional(),
  ativo: z.boolean().optional(),
});

export async function atualizarItem(entrada: unknown, usuarioId: string): Promise<Resultado> {
  const dados = schemaItem.safeParse(entrada);
  if (!dados.success)
    return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const { id: itemId, nome, ativo } = dados.data;

  const item = await db.item.findUnique({ where: { id: itemId } });
  if (!item) return { ok: false, erro: "Item não encontrado." };

  if (nome && nome !== item.nome) {
    const repetido = await db.item.findFirst({ where: { nome, NOT: { id: itemId } } });
    if (repetido) return { ok: false, erro: "Já existe um item com esse nome." };
  }

  await db.item.update({ where: { id: itemId }, data: { nome, ativo } });
  await registrarAuditoria("item_alterado", {
    usuarioId,
    alvo: itemId,
    detalhes: { nome: nome !== item.nome ? { de: item.nome, para: nome } : undefined, ativo },
  });
  return { ok: true };
}

// Calendario ------------------------------------------------------------------

export const schemaDia = z.object({
  data: z.string().refine(ehDataISO, "Data inválida."),
  letivo: z.boolean(),
  observacao: z.string().trim().max(80).optional(),
});

/**
 * Define um dia como letivo ou nao. Dia nao letivo nao aceita entrega: uma entrega
 * planejada nesse dia e removida; uma ja entregue impede a mudanca.
 */
export async function definirDia(entrada: unknown, usuarioId: string): Promise<Resultado> {
  const dados = schemaDia.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados inválidos." };
  const { data, letivo } = dados.data;
  const observacao = dados.data.observacao || null;
  if (ehFimDeSemana(data)) return { ok: false, erro: "Sábado e domingo não têm entrega." };

  const entrega = await db.entrega.findUnique({ where: { data } });
  if (!letivo && entrega?.status === "ENTREGUE") {
    return {
      ok: false,
      erro: `A entrega de ${nomeDoDia(data)} (${formatarDiaMes(data)}) já foi feita.`,
    };
  }

  let mensagem: string | undefined;
  await db.$transaction(async (tx) => {
    if (letivo && !observacao) {
      await tx.diaLetivo.deleteMany({ where: { data } });
    } else {
      await tx.diaLetivo.upsert({
        where: { data },
        update: { letivo, observacao },
        create: { data, letivo, observacao },
      });
    }
    if (!letivo && entrega) {
      await tx.entrega.delete({ where: { id: entrega.id } });
      mensagem = `A entrega de ${formatarDiaMes(data)} foi removida.`;
    }
  });

  await registrarAuditoria("calendario_alterado", {
    usuarioId,
    alvo: data,
    detalhes: { letivo, observacao, entregaRemovida: Boolean(!letivo && entrega) },
  });
  return { ok: true, mensagem };
}

// Configuracoes ---------------------------------------------------------------

export const schemaRegras = z.object({
  permitirRepetirBiscoito: z.boolean(),
  permitirRepetirBebida: z.boolean(),
});

export async function salvarRegras(
  entrada: unknown,
  usuario: { id: string; papel: string },
): Promise<Resultado> {
  if (usuario.papel !== "ADMIN")
    return { ok: false, erro: "Apenas administradores alteram regras." };
  const dados = schemaRegras.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados inválidos." };
  await db.configuracao.upsert({
    where: { id: 1 },
    update: dados.data,
    create: { id: 1, ...dados.data },
  });
  await registrarAuditoria("configuracao_alterada", {
    usuarioId: usuario.id,
    detalhes: dados.data,
  });
  return { ok: true };
}

export const schemaPerfil = z.object({
  nome: z.string().trim().min(2, "Informe o nome.").max(80),
});

export async function atualizarPerfil(entrada: unknown, usuarioId: string): Promise<Resultado> {
  const dados = schemaPerfil.safeParse(entrada);
  if (!dados.success)
    return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
  await db.usuario.update({ where: { id: usuarioId }, data: { nome: dados.data.nome } });
  return { ok: true };
}

export const schemaTema = z.object({ tema: z.enum(["CLARO", "ESCURO", "SISTEMA"]) });

/** Preferencia de tema do proprio usuario (Claro, Escuro ou Sistema). */
export async function definirTema(entrada: unknown, usuarioId: string): Promise<Resultado> {
  const dados = schemaTema.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados inválidos." };
  await db.usuario.update({ where: { id: usuarioId }, data: { tema: dados.data.tema } });
  await registrarAuditoria("tema_alterado", { usuarioId, detalhes: dados.data });
  return { ok: true };
}

export const schemaSenha = z.object({
  atual: z.string().min(1).max(200),
  nova: z.string().max(200),
  confirmacao: z.string().max(200),
});

/** Troca de senha: confere a atual, aplica a politica e encerra as outras sessoes. */
export async function trocarSenha(
  entrada: unknown,
  usuarioId: string,
  sessaoAtualId: string,
): Promise<Resultado> {
  const dados = schemaSenha.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Preencha todos os campos." };
  const { atual, nova, confirmacao } = dados.data;

  const usuario = await db.usuario.findUnique({ where: { id: usuarioId } });
  if (!usuario || !(await verificarSenha(usuario.senhaHash, atual))) {
    return { ok: false, erro: "Senha atual incorreta." };
  }
  if (nova !== confirmacao) return { ok: false, erro: "A confirmação não confere." };
  if (nova === atual) return { ok: false, erro: "A nova senha precisa ser diferente da atual." };
  const problema = problemaNaSenhaNova(nova);
  if (problema) return { ok: false, erro: problema };

  await db.$transaction([
    db.usuario.update({
      where: { id: usuarioId },
      data: { senhaHash: await hashSenha(nova), deveTrocarSenha: false },
    }),
    db.sessao.deleteMany({ where: { usuarioId, NOT: { id: sessaoAtualId } } }),
  ]);
  await registrarAuditoria("senha_alterada", { usuarioId });
  return { ok: true, mensagem: "Senha alterada. As outras sessões foram encerradas." };
}
