"use server";

import { revalidatePath } from "next/cache";
import { alterarStatus, salvarSemana } from "@/server/cardapio-service";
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
import { registrarAuditoria } from "@/lib/auditoria";
import type { SessaoValida } from "@/lib/session";

type Falha = { ok: false; erro: string };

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
    for (const caminho of caminhos) revalidatePath(caminho);
    return resultado;
  } catch (erro) {
    console.error(`[acao:${nome}]`, erro instanceof Error ? erro.message : "erro desconhecido");
    return ERRO_GENERICO;
  }
}

export async function salvarSemanaAcao(entrada: unknown) {
  return protegida("salvarSemana", (s) => salvarSemana(entrada, s.usuario.id), [
    "/cardapio",
    "/painel",
    "/calendario",
  ]);
}

export async function alterarStatusAcao(entrada: unknown) {
  return protegida("alterarStatus", (s) => alterarStatus(entrada, s.usuario.id), [
    "/cardapio",
    "/painel",
  ]);
}

export async function atualizarItemAcao(entrada: unknown) {
  return protegida(
    "atualizarItem",
    (s) => atualizarItem(entrada, s.usuario.id),
    ["/itens", "/cardapio"],
    { papel: "ADMIN" },
  );
}

export async function definirDiaAcao(entrada: unknown) {
  return protegida(
    "definirDia",
    (s) => definirDia(entrada, s.usuario.id),
    ["/calendario", "/cardapio", "/painel"],
    { papel: "ADMIN" },
  );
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

const CAMINHOS_FORNECEDORES = ["/fornecedores"];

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
const CAMINHOS_CALENDARIO = ["/calendario", "/cardapio", "/painel", "/estoque"];

export async function criarItemAcao(entrada: unknown) {
  return protegida(
    "criarItem",
    (s) => criarItem(entrada, s.usuario.id),
    ["/itens", "/cardapio"],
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
