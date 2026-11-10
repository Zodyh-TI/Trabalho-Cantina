"use server";

import { cookies, headers } from "next/headers";
import { z } from "zod";
import { registrarAuditoria } from "@/lib/auditoria";
import { env } from "@/lib/env";
import { ipDaRequisicao, origemPermitida } from "@/lib/origem";
import { destruirSessao, nomeCookieSessao, opcoesCookieSessao, validarSessao } from "@/lib/session";
import { tentarLogin } from "@/server/auth-service";

export type EstadoLogin =
  | { ok: true; nome: string }
  /** bloqueadoAte: timestamp (ms) em que novas tentativas voltam a ser aceitas. */
  | { ok: false; erro: string; bloqueadoAte?: number }
  | null;

const MENSAGEM_CREDENCIAIS = "E-mail ou senha incorretos.";
const MENSAGEM_BLOQUEIO = "Muitas tentativas. Tente novamente em alguns minutos.";

const schemaLogin = z.object({
  email: z.string().trim().max(254).pipe(z.email()),
  senha: z.string().min(1).max(200),
});

export async function entrar(_anterior: EstadoLogin, formulario: FormData): Promise<EstadoLogin> {
  const cabecalhos = await headers();
  if (!origemPermitida(cabecalhos, env().APP_ORIGIN)) {
    return { ok: false, erro: MENSAGEM_CREDENCIAIS };
  }

  const dados = schemaLogin.safeParse({
    email: formulario.get("email"),
    senha: formulario.get("senha"),
  });
  if (!dados.success) return { ok: false, erro: MENSAGEM_CREDENCIAIS };

  const jar = await cookies();
  // Sessao nova a cada login: a anterior, se existir, e descartada.
  await destruirSessao(jar.get(nomeCookieSessao())?.value);

  const resultado = await tentarLogin({
    ...dados.data,
    ip: ipDaRequisicao(cabecalhos),
    userAgent: cabecalhos.get("user-agent") ?? undefined,
  });

  if (!resultado.ok) {
    return resultado.motivo === "bloqueado"
      ? { ok: false, erro: MENSAGEM_BLOQUEIO, bloqueadoAte: resultado.liberaEm.getTime() }
      : { ok: false, erro: MENSAGEM_CREDENCIAIS };
  }

  jar.set(nomeCookieSessao(), resultado.token, opcoesCookieSessao());
  return { ok: true, nome: resultado.usuario.nome };
}

export async function sair(): Promise<{ ok: boolean }> {
  const cabecalhos = await headers();
  if (!origemPermitida(cabecalhos, env().APP_ORIGIN)) return { ok: false };

  const jar = await cookies();
  const token = jar.get(nomeCookieSessao())?.value;
  const sessao = await validarSessao(token);
  await destruirSessao(token);
  jar.delete(nomeCookieSessao());
  if (sessao) await registrarAuditoria("logout", { usuarioId: sessao.usuario.id });
  return { ok: true };
}
