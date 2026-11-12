import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "./db";

export const DURACAO_SESSAO_S = 8 * 60 * 60;
const RENOVAR_ABAIXO_DE_MS = 60 * 60 * 1000;

export function nomeCookieSessao(producao = process.env.NODE_ENV === "production"): string {
  return producao ? "__Host-sessao" : "sessao";
}

/** Atributos do cookie de sessao. Em localhost sem HTTPS, sem Secure e sem prefixo. */
export function opcoesCookieSessao(producao = process.env.NODE_ENV === "production") {
  return {
    httpOnly: true,
    secure: producao,
    sameSite: "lax" as const,
    path: "/",
    maxAge: DURACAO_SESSAO_S,
  };
}

export function gerarToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function criarSessao(
  usuarioId: string,
  contexto: { ip?: string; userAgent?: string } = {},
): Promise<{ token: string; expiraEm: Date }> {
  const token = gerarToken();
  const expiraEm = new Date(Date.now() + DURACAO_SESSAO_S * 1000);
  await db.sessao.create({
    data: {
      tokenHash: hashToken(token),
      usuarioId,
      expiraEm,
      ip: contexto.ip,
      userAgent: contexto.userAgent?.slice(0, 300),
    },
  });
  return { token, expiraEm };
}

export interface UsuarioSessao {
  id: string;
  nome: string;
  email: string;
  papel: "ADMIN" | "OPERADOR";
  deveTrocarSenha: boolean;
  tema: "CLARO" | "ESCURO" | "SISTEMA";
}

export interface SessaoValida {
  sessaoId: string;
  usuario: UsuarioSessao;
  expiraEm: Date;
  /** true quando a validade foi estendida e o cookie precisa ser regravado. */
  renovada: boolean;
}

/** Valida o token; apaga sessoes expiradas e renova as que estao perto de expirar. */
export async function validarSessao(token: string | undefined): Promise<SessaoValida | null> {
  if (!token || token.length > 100) return null;
  const sessao = await db.sessao.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      usuario: {
        select: {
          id: true,
          nome: true,
          email: true,
          papel: true,
          deveTrocarSenha: true,
          tema: true,
          ativo: true,
        },
      },
    },
  });
  if (!sessao) return null;

  // Usuario desativado: nenhuma sessao dele vale (o admin ja as apaga ao desativar).
  if (!sessao.usuario.ativo) {
    await db.sessao.deleteMany({ where: { usuarioId: sessao.usuarioId } }).catch(() => undefined);
    return null;
  }

  const agora = Date.now();
  if (sessao.expiraEm.getTime() <= agora) {
    await db.sessao.delete({ where: { id: sessao.id } }).catch(() => undefined);
    return null;
  }

  let expiraEm = sessao.expiraEm;
  let renovada = false;
  if (expiraEm.getTime() - agora < RENOVAR_ABAIXO_DE_MS) {
    expiraEm = new Date(agora + DURACAO_SESSAO_S * 1000);
    await db.sessao.update({ where: { id: sessao.id }, data: { expiraEm } });
    renovada = true;
  }

  const { ativo: _ativo, ...usuario } = sessao.usuario;
  void _ativo;
  return { sessaoId: sessao.id, usuario, expiraEm, renovada };
}

export async function destruirSessao(token: string | undefined): Promise<void> {
  if (!token) return;
  await db.sessao.deleteMany({ where: { tokenHash: hashToken(token) } });
}
