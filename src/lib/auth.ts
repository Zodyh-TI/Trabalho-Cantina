import "server-only";
import { randomBytes } from "node:crypto";
import { conferirSenha, gerarHashSenha } from "./senha";
import { env } from "./env";

export function hashSenha(senha: string): Promise<string> {
  return gerarHashSenha(senha, env().AUTH_PEPPER);
}

export function verificarSenha(hash: string, senha: string): Promise<boolean> {
  return conferirSenha(hash, senha, env().AUTH_PEPPER);
}

let hashFicticio: Promise<string> | undefined;

/**
 * Quando o e-mail nao existe, a senha e conferida contra este hash para que a
 * resposta leve o mesmo tempo e nao revele quais e-mails estao cadastrados.
 */
export function verificarContraHashFicticio(senha: string): Promise<boolean> {
  hashFicticio ??= hashSenha(randomBytes(32).toString("base64url"));
  return hashFicticio.then((h) => verificarSenha(h, senha)).then(() => false);
}
