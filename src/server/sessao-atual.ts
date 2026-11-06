import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { env } from "@/lib/env";
import { origemPermitida } from "@/lib/origem";
import { nomeCookieSessao, validarSessao, type SessaoValida } from "@/lib/session";

export const sessaoAtual = cache(async (): Promise<SessaoValida | null> => {
  const token = (await cookies()).get(nomeCookieSessao())?.value;
  return validarSessao(token);
});

/** Para paginas: sem sessao valida, volta para o login. */
export async function exigirSessao(): Promise<SessaoValida> {
  const sessao = await sessaoAtual();
  if (!sessao) redirect("/login");
  return sessao;
}

export class AcaoNegada extends Error {
  constructor() {
    super("Acao nao permitida.");
    this.name = "AcaoNegada";
  }
}

/**
 * Para Server Actions que alteram dados: confere Origin e revalida a sessao.
 * Com troca de senha pendente, so a propria troca e permitida.
 */
export async function exigirSessaoParaAcao(
  opcoes: { permitirSenhaPendente?: boolean } = {},
): Promise<SessaoValida> {
  if (!origemPermitida(await headers(), env().APP_ORIGIN)) throw new AcaoNegada();
  const sessao = await sessaoAtual();
  if (!sessao) throw new AcaoNegada();
  if (sessao.usuario.deveTrocarSenha && !opcoes.permitirSenhaPendente) throw new AcaoNegada();
  return sessao;
}
