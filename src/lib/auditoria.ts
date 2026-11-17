import "server-only";
import { db } from "./db";

export type AcaoAuditoria =
  | "login"
  | "logout"
  | "falha_login"
  | "login_bloqueado"
  | "cardapio_salvo"
  | "entrega_status"
  | "entrega_registrada"
  | "entrega_corrigida"
  | "item_alterado"
  | "calendario_alterado"
  | "configuracao_alterada"
  | "senha_alterada"
  | "fornecedor_alterado"
  | "compra_registrada"
  | "compra_excluida"
  | "relatorio_gerado"
  | "tema_alterado"
  | "usuario_criado"
  | "usuario_alterado"
  | "usuario_senha_redefinida"
  | "acesso_negado"
  | "recebimento_registrado"
  | "recebimento_estornado"
  | "estoque_descarte"
  | "estoque_ajuste"
  | "estoque_reposicao_solicitada"
  | "ocorrencia_registrada"
  | "ocorrencia_status"
  | "avaliacao_ocultada";

/** Registro somente de insercao. Nunca grave senha, token ou hash em detalhes. */
export async function registrarAuditoria(
  acao: AcaoAuditoria,
  dados: { usuarioId?: string | null; alvo?: string; detalhes?: Record<string, unknown> } = {},
): Promise<void> {
  try {
    await db.auditoria.create({
      data: {
        acao,
        usuarioId: dados.usuarioId ?? null,
        alvo: dados.alvo,
        detalhes: dados.detalhes ? JSON.stringify(dados.detalhes) : null,
      },
    });
  } catch (erro) {
    // Falha de auditoria nao derruba a operacao; vai para o log sem dados pessoais.
    console.error("[auditoria] falha ao registrar", acao, erro instanceof Error ? erro.name : "");
  }
}
