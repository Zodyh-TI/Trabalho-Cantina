"use server";

import { cookies, headers } from "next/headers";
import { env } from "@/lib/env";
import { ipDaRequisicao, origemPermitida } from "@/lib/origem";
import { COOKIE_AVALIACAO, enviarAvaliacao, segundosAteFimDoDia } from "@/server/avaliacao-service";

export type EstadoAvaliacao = { ok: boolean; erro?: string };

/**
 * Envio publico da avaliacao (rota /avaliacao, sem login). Confere Origin, grava a
 * avaliacao anonima e marca o cookie estritamente necessario "avaliacao_enviada" ate o
 * fim do dia, para a mesma entrega nao ser avaliada de novo neste aparelho.
 */
export async function enviarAvaliacaoAcao(
  _anterior: EstadoAvaliacao,
  formulario: FormData,
): Promise<EstadoAvaliacao> {
  const cabecalhos = await headers();
  if (!origemPermitida(cabecalhos, env().APP_ORIGIN)) {
    return { ok: false, erro: "Envio recusado. Recarregue a página." };
  }
  const jar = await cookies();
  try {
    const r = await enviarAvaliacao(
      {
        token: formulario.get("token"),
        entregaId: formulario.get("entregaId"),
        nota: formulario.get("nota"),
        aspectos: formulario.getAll("aspectos"),
        comentario: formulario.get("comentario") ?? "",
        turma: formulario.get("turma") ?? "",
        site: formulario.get("site") ?? "",
      },
      { ip: ipDaRequisicao(cabecalhos), cookieEnviada: jar.get(COOKIE_AVALIACAO)?.value },
    );
    if (!r.ok) return r.silencioso ? { ok: true } : { ok: false, erro: r.erro };
    jar.set(COOKIE_AVALIACAO, r.entregaId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/avaliacao",
      maxAge: segundosAteFimDoDia(),
    });
    return { ok: true };
  } catch (erro) {
    console.error("[acao:avaliacao]", erro instanceof Error ? erro.message : "erro desconhecido");
    return { ok: false, erro: "Não foi possível enviar. Tente de novo." };
  }
}
