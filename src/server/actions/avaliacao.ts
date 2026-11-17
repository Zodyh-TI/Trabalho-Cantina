"use server";

import { headers } from "next/headers";
import { env } from "@/lib/env";
import { ipDaRequisicao, origemPermitida } from "@/lib/origem";
import { enviarAvaliacao } from "@/server/avaliacao-service";

export type EstadoAvaliacao = { ok: boolean; erro?: string };

/**
 * Envio publico da avaliacao (rota /avaliacao, sem login). Confere Origin e grava a
 * avaliacao com o prontuario do aluno (uma por prontuario por dia). Nao grava cookie: o
 * limite por aluno e o prontuario, e o limite por IP so barra rajadas (30 por minuto),
 * porque toda a turma usa o mesmo Wi-Fi da escola.
 */
export async function enviarAvaliacaoAcao(
  _anterior: EstadoAvaliacao,
  formulario: FormData,
): Promise<EstadoAvaliacao> {
  const cabecalhos = await headers();
  if (!origemPermitida(cabecalhos, env().APP_ORIGIN)) {
    return { ok: false, erro: "Envio recusado. Recarregue a página." };
  }
  try {
    const r = await enviarAvaliacao(
      {
        token: formulario.get("token"),
        entregaId: formulario.get("entregaId"),
        prontuario: formulario.get("prontuario") ?? "",
        nota: formulario.get("nota"),
        aspectos: formulario.getAll("aspectos"),
        comentario: formulario.get("comentario") ?? "",
        turma: formulario.get("turma") ?? "",
        site: formulario.get("site") ?? "",
      },
      { ip: ipDaRequisicao(cabecalhos) },
    );
    if (!r.ok) return r.silencioso ? { ok: true } : { ok: false, erro: r.erro };
    return { ok: true };
  } catch (erro) {
    // Nunca registra o prontuario nem o formulario no log.
    console.error("[acao:avaliacao]", erro instanceof Error ? erro.name : "erro desconhecido");
    return { ok: false, erro: "Não foi possível enviar. Tente de novo." };
  }
}
