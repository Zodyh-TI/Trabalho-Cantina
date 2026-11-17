"use server";

import { revalidatePath } from "next/cache";
import { alterarStatus, salvarSemana } from "@/server/cardapio-service";
import { salvarMes } from "@/server/cardapio-mes-service";
import { registrarEntrega } from "@/server/entrega-service";
import {
  importarProntuarios,
  limparListaProntuarios,
  salvarPadraoProntuario,
} from "@/server/prontuarios-service";
import {
  alterarStatusOcorrencia,
  ocultarAvaliacao,
  previaOcorrencia,
  registrarOcorrencia,
} from "@/server/ocorrencias-service";
import {
  atualizarItem,
  atualizarPerfil,
  criarItem,
  definirDia,
  definirTema,
  salvarRegras,
  trocarSenha,
} from "@/server/cadastros-service";
import {
  alterarFornecedor,
  criarFornecedor,
  excluirCompra,
  registrarCompra,
} from "@/server/fornecedores-service";
import { exigirSessaoParaAcao, type AcaoNegada } from "@/server/sessao-atual";
import { alterarUsuario, criarUsuario, gerarNovaSenha } from "@/server/usuarios-service";
import {
  definirReposicao,
  previaDia,
  registrarFeriadoNaoPrevisto,
} from "@/server/calendario-service";
import { salvarAnoLetivo, salvarConfiguracoes } from "@/server/configuracoes-service";
import {
  ajustarEstoque,
  descartarLote,
  estornarRecebimento,
  marcarSolicitado,
  registrarRecebimento,
} from "@/server/estoque-service";
import { registrarAuditoria } from "@/lib/auditoria";
import type { SessaoValida } from "@/lib/session";

type Falha = { ok: false; erro: string };

/** Telas que mostram entregas, estoque ou o contador de dias letivos. */
const CAMINHOS_ENTREGA = ["/cardapio", "/painel", "/calendario", "/estoque"];
const CAMINHOS_CALENDARIO = CAMINHOS_ENTREGA;

const SESSAO_EXPIRADA: Falha = { ok: false, erro: "Sessão expirada. Entre novamente." };
const ERRO_GENERICO: Falha = { ok: false, erro: "Não foi possível concluir. Tente de novo." };
const SO_ADMIN: Falha = { ok: false, erro: "Apenas administradores podem fazer isso." };

/**
 * Permissoes (v2). Admin faz tudo. Operador registra entregas, recebimentos e ocorrencias,
 * planeja o cardapio e muda o proprio perfil, senha e tema. So admin: usuarios, ano letivo,
 * configuracoes gerais, itens, calendario, estorno de recebimento e ajuste de estoque.
 */
type Papel = "ADMIN" | "OPERADOR";

/**
 * Toda acao que altera dados passa por aqui: confere Origin, sessao e papel, executa e
 * devolve erro generico em falha inesperada (o detalhe vai so para o log).
 */
async function protegida<T>(
  nome: string,
  executar: (sessao: SessaoValida) => Promise<T>,
  caminhos: string[],
  opcoes: { permitirSenhaPendente?: boolean; papel?: Papel } = {},
): Promise<T | Falha> {
  let sessao: SessaoValida;
  try {
    sessao = await exigirSessaoParaAcao(opcoes);
  } catch (erro) {
    if ((erro as AcaoNegada)?.name === "AcaoNegada") return SESSAO_EXPIRADA;
    throw erro;
  }
  if (opcoes.papel === "ADMIN" && sessao.usuario.papel !== "ADMIN") {
    await registrarAuditoria("acesso_negado", { usuarioId: sessao.usuario.id, alvo: nome });
    return SO_ADMIN;
  }
  try {
    const resultado = await executar(sessao);
    // So revalida quando algo mudou: uma falha (ok: false) nao altera dados, e revalidar
    // re-renderiza a pagina e reinicia o formulario que a pessoa esta corrigindo.
    const falhou =
      typeof resultado === "object" &&
      resultado !== null &&
      "ok" in resultado &&
      resultado.ok === false;
    if (!falhou) for (const caminho of caminhos) revalidatePath(caminho);
    return resultado;
  } catch (erro) {
    console.error(`[acao:${nome}]`, erro instanceof Error ? erro.message : "erro desconhecido");
    return ERRO_GENERICO;
  }
}

export async function salvarSemanaAcao(entrada: unknown) {
  return protegida("salvarSemana", (s) => salvarSemana(entrada, s.usuario.id), CAMINHOS_ENTREGA);
}

export async function salvarMesAcao(entrada: unknown) {
  return protegida("salvarMes", (s) => salvarMes(entrada, s.usuario.id), CAMINHOS_ENTREGA);
}

export async function alterarStatusAcao(entrada: unknown) {
  // Marcar ou desmarcar "Entregue" baixa ou estorna o estoque.
  return protegida("alterarStatus", (s) => alterarStatus(entrada, s.usuario.id), CAMINHOS_ENTREGA);
}

/**
 * Registra (ou corrige) a quantidade realmente entregue no dia. Unica action usada pelo
 * Cardapio e pelo Estoque; revalida as duas telas (e Painel e Calendario).
 */
export async function registrarEntregaAcao(entrada: unknown) {
  return protegida(
    "registrarEntrega",
    (s) => registrarEntrega(entrada, s.usuario),
    CAMINHOS_ENTREGA,
  );
}

export async function atualizarItemAcao(entrada: unknown) {
  return protegida(
    "atualizarItem",
    (s) => atualizarItem(entrada, s.usuario.id),
    ["/itens", "/cardapio", "/estoque", "/painel"],
    { papel: "ADMIN" },
  );
}

export async function definirDiaAcao(entrada: unknown) {
  return protegida("definirDia", (s) => definirDia(entrada, s.usuario.id), CAMINHOS_CALENDARIO, {
    papel: "ADMIN",
  });
}

export async function salvarRegrasAcao(entrada: unknown) {
  return protegida(
    "salvarRegras",
    (s) => salvarRegras(entrada, s.usuario),
    ["/configuracoes", "/cardapio"],
    { papel: "ADMIN" },
  );
}

export async function atualizarPerfilAcao(entrada: unknown) {
  return protegida("atualizarPerfil", (s) => atualizarPerfil(entrada, s.usuario.id), [
    "/configuracoes",
    "/painel",
  ]);
}

export async function definirTemaAcao(entrada: unknown) {
  // Sem revalidar caminhos: o cliente ja aplicou o tema; o servidor so guarda a escolha.
  return protegida("definirTema", (s) => definirTema(entrada, s.usuario.id), []);
}

export async function trocarSenhaAcao(entrada: unknown) {
  return protegida(
    "trocarSenha",
    (s) => trocarSenha(entrada, s.usuario.id, s.sessaoId),
    ["/configuracoes", "/painel"],
    { permitirSenhaPendente: true },
  );
}

const CAMINHOS_FORNECEDORES = ["/estoque"];

export async function criarFornecedorAcao(entrada: unknown) {
  return protegida(
    "criarFornecedor",
    (s) => criarFornecedor(entrada, s.usuario.id),
    CAMINHOS_FORNECEDORES,
  );
}

export async function alterarFornecedorAcao(entrada: unknown) {
  return protegida(
    "alterarFornecedor",
    (s) => alterarFornecedor(entrada, s.usuario.id),
    CAMINHOS_FORNECEDORES,
  );
}

export async function registrarCompraAcao(entrada: unknown) {
  return protegida(
    "registrarCompra",
    (s) => registrarCompra(entrada, s.usuario.id),
    CAMINHOS_FORNECEDORES,
  );
}

export async function excluirCompraAcao(entrada: unknown) {
  return protegida(
    "excluirCompra",
    (s) => excluirCompra(entrada, s.usuario.id),
    CAMINHOS_FORNECEDORES,
  );
}

// Usuarios (so admin) ------------------------------------------------------------

const CAMINHOS_USUARIOS = ["/configuracoes/usuarios"];

export async function criarUsuarioAcao(entrada: unknown) {
  return protegida("criarUsuario", (s) => criarUsuario(entrada, s.usuario), CAMINHOS_USUARIOS, {
    papel: "ADMIN",
  });
}

export async function alterarUsuarioAcao(entrada: unknown) {
  return protegida("alterarUsuario", (s) => alterarUsuario(entrada, s.usuario), CAMINHOS_USUARIOS, {
    papel: "ADMIN",
  });
}

export async function gerarNovaSenhaAcao(entrada: unknown) {
  return protegida("gerarNovaSenha", (s) => gerarNovaSenha(entrada, s.usuario), CAMINHOS_USUARIOS, {
    papel: "ADMIN",
  });
}

// Itens, calendario e ano letivo (so admin) -----------------------------------------

const ADMIN = { papel: "ADMIN" } as const;

export async function criarItemAcao(entrada: unknown) {
  return protegida(
    "criarItem",
    (s) => criarItem(entrada, s.usuario.id),
    ["/itens", "/cardapio", "/estoque"],
    ADMIN,
  );
}

export async function previaDiaAcao(entrada: unknown) {
  return protegida("previaDia", () => previaDia(entrada), [], ADMIN);
}

export async function registrarFeriadoNaoPrevistoAcao(entrada: unknown) {
  return protegida(
    "registrarFeriadoNaoPrevisto",
    (s) => registrarFeriadoNaoPrevisto(entrada, s.usuario.id),
    CAMINHOS_CALENDARIO,
    ADMIN,
  );
}

export async function definirReposicaoAcao(entrada: unknown) {
  return protegida(
    "definirReposicao",
    (s) => definirReposicao(entrada, s.usuario.id),
    CAMINHOS_CALENDARIO,
    ADMIN,
  );
}

export async function salvarAnoLetivoAcao(entrada: unknown) {
  return protegida(
    "salvarAnoLetivo",
    (s) => salvarAnoLetivo(entrada, s.usuario.id),
    ["/configuracoes", ...CAMINHOS_CALENDARIO],
    ADMIN,
  );
}

export async function salvarConfiguracoesAcao(entrada: unknown) {
  return protegida(
    "salvarConfiguracoes",
    (s) => salvarConfiguracoes(entrada, s.usuario.id),
    ["/configuracoes", "/estoque", "/painel"],
    ADMIN,
  );
}

// Estoque -----------------------------------------------------------------------------

const CAMINHOS_ESTOQUE = ["/estoque", "/painel", "/cardapio"];

export async function registrarRecebimentoAcao(entrada: unknown) {
  return protegida(
    "registrarRecebimento",
    (s) => registrarRecebimento(entrada, s.usuario.id),
    CAMINHOS_ESTOQUE,
  );
}

export async function estornarRecebimentoAcao(entrada: unknown) {
  return protegida(
    "estornarRecebimento",
    (s) => estornarRecebimento(entrada, s.usuario.id),
    CAMINHOS_ESTOQUE,
    ADMIN,
  );
}

export async function descartarLoteAcao(entrada: unknown) {
  return protegida("descartarLote", (s) => descartarLote(entrada, s.usuario.id), CAMINHOS_ESTOQUE);
}

export async function ajustarEstoqueAcao(entrada: unknown) {
  return protegida(
    "ajustarEstoque",
    (s) => ajustarEstoque(entrada, s.usuario.id),
    CAMINHOS_ESTOQUE,
    ADMIN,
  );
}

export async function marcarSolicitadoAcao(entrada: unknown) {
  return protegida(
    "marcarSolicitado",
    (s) => marcarSolicitado(entrada, s.usuario),
    CAMINHOS_ESTOQUE,
  );
}

// Ocorrencias ---------------------------------------------------------------------------

// Uma ocorrencia pode descartar unidades de um lote (perda).
const CAMINHOS_OCORRENCIAS = ["/ocorrencias", "/estoque", "/painel"];

export async function previaOcorrenciaAcao(entrada: unknown) {
  return protegida("previaOcorrencia", () => previaOcorrencia(entrada), []);
}

/** Recebe FormData (campos + ate 3 fotos). */
export async function registrarOcorrenciaAcao(formulario: FormData) {
  return protegida(
    "registrarOcorrencia",
    (s) => registrarOcorrencia(formulario, s.usuario.id),
    CAMINHOS_OCORRENCIAS,
  );
}

export async function alterarStatusOcorrenciaAcao(entrada: unknown) {
  return protegida(
    "alterarStatusOcorrencia",
    (s) => alterarStatusOcorrencia(entrada, s.usuario.id),
    CAMINHOS_OCORRENCIAS,
  );
}

export async function ocultarAvaliacaoAcao(entrada: unknown) {
  return protegida(
    "ocultarAvaliacao",
    (s) => ocultarAvaliacao(entrada, s.usuario.id),
    CAMINHOS_OCORRENCIAS,
    ADMIN,
  );
}

// Prontuarios da avaliacao (so admin) ---------------------------------------------------

export async function salvarPadraoProntuarioAcao(entrada: unknown) {
  return protegida(
    "salvarPadraoProntuario",
    (s) => salvarPadraoProntuario(entrada, s.usuario.id),
    ["/configuracoes", "/avaliacao"],
    ADMIN,
  );
}

/** Recebe FormData com o arquivo CSV ("arquivo"). */
export async function importarProntuariosAcao(formulario: FormData) {
  return protegida(
    "importarProntuarios",
    (s) => importarProntuarios(formulario, s.usuario.id),
    ["/configuracoes"],
    ADMIN,
  );
}

export async function limparProntuariosAcao() {
  return protegida(
    "limparProntuarios",
    (s) => limparListaProntuarios(s.usuario.id),
    ["/configuracoes"],
    ADMIN,
  );
}
