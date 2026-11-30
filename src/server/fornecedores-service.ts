import "server-only";
import { z } from "zod";
import { ehDataISO, hojeNaEscola, somarDias, type DataISO } from "@/domain/datas";
import { resumirPeriodo, ultimos7Dias, type ResumoPeriodo } from "@/domain/fornecedores";
import { registrarAuditoria } from "@/lib/auditoria";
import { db } from "@/lib/db";
import { ehViolacaoDeUnicidade } from "@/lib/db-erros";
import type { Resultado } from "./cadastros-service";

const id = z.string().min(1).max(64);
const texto = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);

// Fornecedores ----------------------------------------------------------------

export const schemaFornecedor = z.object({
  nome: z.string().trim().min(2, "O nome precisa de pelo menos 2 caracteres.").max(80),
  cnpj: texto(18).refine(
    (v) => v === null || /^\d{14}$/.test(v.replace(/\D/g, "")),
    "CNPJ deve ter 14 dígitos.",
  ),
  contato: texto(120),
});

export async function criarFornecedor(entrada: unknown, usuarioId: string): Promise<Resultado> {
  const dados = schemaFornecedor.safeParse(entrada);
  if (!dados.success)
    return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const { nome, contato } = dados.data;
  const cnpj = dados.data.cnpj?.replace(/\D/g, "") ?? null;

  if (await db.fornecedor.findUnique({ where: { nome } })) {
    return { ok: false, erro: "Já existe um fornecedor com esse nome." };
  }
  let criado: { id: string };
  try {
    criado = await db.fornecedor.create({ data: { nome, cnpj, contato }, select: { id: true } });
  } catch (erro) {
    if (ehViolacaoDeUnicidade(erro))
      return { ok: false, erro: "Já existe um fornecedor com esse nome." };
    throw erro;
  }
  await registrarAuditoria("fornecedor_alterado", {
    usuarioId,
    alvo: criado.id,
    detalhes: { criado: nome },
  });
  return { ok: true, mensagem: `${nome} cadastrado.` };
}

export const schemaAtivoFornecedor = z.object({ id, ativo: z.boolean() });

export async function alterarFornecedor(entrada: unknown, usuarioId: string): Promise<Resultado> {
  const dados = schemaAtivoFornecedor.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados inválidos." };
  const existe = await db.fornecedor.findUnique({ where: { id: dados.data.id } });
  if (!existe) return { ok: false, erro: "Fornecedor não encontrado." };
  await db.fornecedor.update({ where: { id: existe.id }, data: { ativo: dados.data.ativo } });
  await registrarAuditoria("fornecedor_alterado", {
    usuarioId,
    alvo: existe.id,
    detalhes: { ativo: dados.data.ativo },
  });
  return { ok: true };
}

// Cobrancas -------------------------------------------------------------------

/** Quantidade e preco tem teto para barrar erro de digitacao (ex.: 10000000 unidades). */
export const schemaCompra = z.object({
  data: z.string().refine(ehDataISO, "Data inválida."),
  fornecedorId: id,
  itemId: id,
  quantidade: z
    .number()
    .int("Quantidade em unidades inteiras.")
    .min(1, "Quantidade mínima: 1.")
    .max(100_000, "Quantidade acima do limite."),
  precoUnitarioCentavos: z
    .number()
    .int()
    .min(1, "Informe o preço.")
    .max(10_000_000, "Preço acima do limite."),
  observacao: texto(200),
});

export async function registrarCompra(entrada: unknown, usuarioId: string): Promise<Resultado> {
  const dados = schemaCompra.safeParse(entrada);
  if (!dados.success)
    return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const c = dados.data;
  if (c.data > hojeNaEscola()) return { ok: false, erro: "A data não pode estar no futuro." };

  const [fornecedor, item] = await Promise.all([
    db.fornecedor.findUnique({ where: { id: c.fornecedorId } }),
    db.item.findUnique({ where: { id: c.itemId } }),
  ]);
  if (!fornecedor?.ativo) return { ok: false, erro: "Fornecedor inativo ou inexistente." };
  if (!item) return { ok: false, erro: "Item não encontrado." };

  const compra = await db.compra.create({ data: { ...c, criadoPorId: usuarioId } });
  await registrarAuditoria("compra_registrada", {
    usuarioId,
    alvo: compra.id,
    detalhes: {
      fornecedor: fornecedor.nome,
      item: item.nome,
      quantidade: c.quantidade,
      precoUnitarioCentavos: c.precoUnitarioCentavos,
      data: c.data,
    },
  });
  return { ok: true, mensagem: "Cobrança registrada." };
}

export async function excluirCompra(entrada: unknown, usuarioId: string): Promise<Resultado> {
  const dados = z.object({ id }).safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados inválidos." };
  const compra = await db.compra.findUnique({ where: { id: dados.data.id } });
  if (!compra) return { ok: false, erro: "Lançamento não encontrado." };
  await db.compra.delete({ where: { id: compra.id } });
  await registrarAuditoria("compra_excluida", {
    usuarioId,
    alvo: compra.id,
    detalhes: {
      data: compra.data,
      quantidade: compra.quantidade,
      precoUnitarioCentavos: compra.precoUnitarioCentavos,
    },
  });
  return { ok: true, mensagem: "Lançamento excluído." };
}

// Consultas -------------------------------------------------------------------

export interface CompraRegistrada {
  id: string;
  data: DataISO;
  fornecedor: string;
  item: string;
  quantidade: number;
  precoUnitarioCentavos: number;
  observacao: string | null;
}

export async function comprasEntre(inicio: DataISO, fim: DataISO): Promise<CompraRegistrada[]> {
  const compras = await db.compra.findMany({
    where: { data: { gte: inicio, lte: fim } },
    include: { fornecedor: { select: { nome: true } }, item: { select: { nome: true } } },
    orderBy: [{ data: "desc" }, { criadoEm: "desc" }],
  });
  return compras.map((c) => ({
    id: c.id,
    data: c.data,
    fornecedor: c.fornecedor.nome,
    item: c.item.nome,
    quantidade: c.quantidade,
    precoUnitarioCentavos: c.precoUnitarioCentavos,
    observacao: c.observacao,
  }));
}

export interface DadosFornecedores {
  hoje: DataISO;
  fornecedores: Array<{
    id: string;
    nome: string;
    cnpj: string | null;
    contato: string | null;
    ativo: boolean;
    total30DiasCentavos: number;
  }>;
  itens: Array<{ id: string; nome: string; categoria: string }>;
  recentes: CompraRegistrada[];
  semana: ResumoPeriodo;
  semanaAnterior: ResumoPeriodo;
  mes: ResumoPeriodo;
}

/** Tudo que a tela de fornecedores mostra: ultimos 30 dias de cobrancas. */
export async function dadosFornecedores(hoje = hojeNaEscola()): Promise<DadosFornecedores> {
  const inicio30 = somarDias(hoje, -29);
  const { inicio, fim } = ultimos7Dias(hoje);
  const [fornecedores, itens, compras, anteriores] = await Promise.all([
    db.fornecedor.findMany({ orderBy: [{ ativo: "desc" }, { nome: "asc" }] }),
    db.item.findMany({
      where: { ativo: true },
      select: { id: true, nome: true, categoria: true },
      orderBy: [{ categoria: "asc" }, { nome: "asc" }],
    }),
    comprasEntre(inicio30, hoje),
    comprasEntre(somarDias(inicio, -7), somarDias(inicio, -1)),
  ]);
  const totalPorFornecedor = new Map<string, number>();
  for (const c of compras) {
    totalPorFornecedor.set(
      c.fornecedor,
      (totalPorFornecedor.get(c.fornecedor) ?? 0) + c.quantidade * c.precoUnitarioCentavos,
    );
  }
  return {
    hoje,
    fornecedores: fornecedores.map((f) => ({
      id: f.id,
      nome: f.nome,
      cnpj: f.cnpj,
      contato: f.contato,
      ativo: f.ativo,
      total30DiasCentavos: totalPorFornecedor.get(f.nome) ?? 0,
    })),
    itens,
    recentes: compras.slice(0, 40),
    semana: resumirPeriodo(compras, inicio, fim),
    semanaAnterior: resumirPeriodo(anteriores, somarDias(inicio, -7), somarDias(inicio, -1)),
    mes: resumirPeriodo(compras, inicio30, hoje),
  };
}
