import "server-only";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { hashSenha } from "@/lib/auth";
import { registrarAuditoria } from "@/lib/auditoria";
import { db } from "@/lib/db";
import { ehViolacaoDeUnicidade } from "@/lib/db-erros";

export type ResultadoUsuario =
  { ok: true; mensagem?: string; senhaTemporaria?: string } | { ok: false; erro: string };

interface Ator {
  id: string;
  papel: "ADMIN" | "OPERADOR";
}

// Sem caracteres que se confundem (0/O, 1/l/I) para a senha ditada ou copiada.
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/** Senha temporaria de 12 caracteres, de gerador criptografico. */
export function gerarSenhaTemporaria(tamanho = 12): string {
  let senha = "";
  for (let i = 0; i < tamanho; i++) senha += ALFABETO[randomInt(ALFABETO.length)];
  return senha;
}

function exigeAdmin(ator: Ator): ResultadoUsuario | null {
  return ator.papel === "ADMIN"
    ? null
    : { ok: false, erro: "Apenas administradores gerenciam usuários." };
}

export interface UsuarioLista {
  id: string;
  nome: string;
  email: string;
  papel: "ADMIN" | "OPERADOR";
  ativo: boolean;
  ultimoAcessoEm: Date | null;
  deveTrocarSenha: boolean;
}

export async function listarUsuarios(ator: Ator): Promise<UsuarioLista[] | null> {
  if (ator.papel !== "ADMIN") return null;
  return db.usuario.findMany({
    select: {
      id: true,
      nome: true,
      email: true,
      papel: true,
      ativo: true,
      ultimoAcessoEm: true,
      deveTrocarSenha: true,
    },
    orderBy: [{ ativo: "desc" }, { nome: "asc" }],
  });
}

export const schemaNovoUsuario = z.object({
  nome: z.string().trim().min(2, "Informe o nome.").max(80),
  email: z.email("E-mail inválido.").trim().toLowerCase().max(120),
  papel: z.enum(["ADMIN", "OPERADOR"]),
});

/** Cria o usuario com senha temporaria (devolvida uma unica vez) e troca obrigatoria. */
export async function criarUsuario(entrada: unknown, ator: Ator): Promise<ResultadoUsuario> {
  const negado = exigeAdmin(ator);
  if (negado) return negado;
  const dados = schemaNovoUsuario.safeParse(entrada);
  if (!dados.success)
    return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const { nome, email, papel } = dados.data;
  if (await db.usuario.findUnique({ where: { email } })) {
    return { ok: false, erro: "Já existe um usuário com esse e-mail." };
  }
  const senhaTemporaria = gerarSenhaTemporaria();
  const senhaHash = await hashSenha(senhaTemporaria);
  let criado: { id: string };
  try {
    criado = await db.usuario.create({
      data: { nome, email, papel, senhaHash, deveTrocarSenha: true },
      select: { id: true },
    });
  } catch (erro) {
    // Duas abas criando o mesmo e-mail ao mesmo tempo: o indice unico decide.
    if (ehViolacaoDeUnicidade(erro))
      return { ok: false, erro: "Já existe um usuário com esse e-mail." };
    throw erro;
  }
  await registrarAuditoria("usuario_criado", {
    usuarioId: ator.id,
    alvo: criado.id,
    detalhes: { email, papel },
  });
  return { ok: true, mensagem: `${nome} cadastrado.`, senhaTemporaria };
}

export const schemaAlterarUsuario = z.object({
  id: z.string().min(1).max(64),
  ativo: z.boolean().optional(),
  papel: z.enum(["ADMIN", "OPERADOR"]).optional(),
});

/**
 * Desativa (encerra todas as sessoes), reativa ou troca o papel. O admin nao desativa a si
 * mesmo, e o ultimo admin ativo nao perde o papel nem e desativado.
 */
export async function alterarUsuario(entrada: unknown, ator: Ator): Promise<ResultadoUsuario> {
  const negado = exigeAdmin(ator);
  if (negado) return negado;
  const dados = schemaAlterarUsuario.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados inválidos." };
  const { id, ativo, papel } = dados.data;
  const alvo = await db.usuario.findUnique({ where: { id } });
  if (!alvo) return { ok: false, erro: "Usuário não encontrado." };

  if (ativo === false && id === ator.id) {
    return { ok: false, erro: "Você não pode desativar o próprio usuário." };
  }
  const perdeAdmin =
    alvo.papel === "ADMIN" && alvo.ativo && (ativo === false || papel === "OPERADOR");
  if (perdeAdmin) {
    const admins = await db.usuario.count({ where: { papel: "ADMIN", ativo: true } });
    if (admins <= 1)
      return { ok: false, erro: "É preciso manter pelo menos um administrador ativo." };
  }

  await db.$transaction(async (tx) => {
    await tx.usuario.update({ where: { id }, data: { ativo, papel } });
    if (ativo === false) await tx.sessao.deleteMany({ where: { usuarioId: id } });
  });
  await registrarAuditoria("usuario_alterado", {
    usuarioId: ator.id,
    alvo: id,
    detalhes: { ativo, papel },
  });
  const mensagem =
    ativo === false
      ? `${alvo.nome} desativado. As sessões dele foram encerradas.`
      : ativo === true
        ? `${alvo.nome} reativado.`
        : `Papel de ${alvo.nome} alterado.`;
  return { ok: true, mensagem };
}

export const schemaNovaSenha = z.object({ id: z.string().min(1).max(64) });

/** Gera nova senha temporaria, obriga a troca e encerra as sessoes do usuario. */
export async function gerarNovaSenha(entrada: unknown, ator: Ator): Promise<ResultadoUsuario> {
  const negado = exigeAdmin(ator);
  if (negado) return negado;
  const dados = schemaNovaSenha.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados inválidos." };
  const alvo = await db.usuario.findUnique({ where: { id: dados.data.id } });
  if (!alvo) return { ok: false, erro: "Usuário não encontrado." };
  const senhaTemporaria = gerarSenhaTemporaria();
  await db.$transaction([
    db.usuario.update({
      where: { id: alvo.id },
      data: { senhaHash: await hashSenha(senhaTemporaria), deveTrocarSenha: true },
    }),
    db.sessao.deleteMany({ where: { usuarioId: alvo.id } }),
  ]);
  await registrarAuditoria("usuario_senha_redefinida", { usuarioId: ator.id, alvo: alvo.id });
  return { ok: true, mensagem: `Nova senha temporária para ${alvo.nome}.`, senhaTemporaria };
}
