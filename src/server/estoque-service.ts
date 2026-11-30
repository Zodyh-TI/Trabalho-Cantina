import "server-only";
import { z } from "zod";
import { ehDataISO, hojeNaEscola, type DataISO } from "@/domain/datas";
import { formatarNumero, planejarBaixa, type LoteSaldo } from "@/domain/estoque";
import { registrarAuditoria } from "@/lib/auditoria";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

export type ResultadoEstoque =
  | { ok: true; mensagem?: string }
  | { ok: false; erro: string; faltaEstoque?: { itemId: string; nome: string } };

// Saldos -------------------------------------------------------------------------

/** Lotes de um item com o saldo (soma das movimentacoes). */
export async function lotesComSaldo(itemId: string, cliente: Tx | typeof db = db) {
  const [lotes, somas] = await Promise.all([
    cliente.lote.findMany({ where: { itemId }, orderBy: { validade: "asc" } }),
    cliente.movimentacaoEstoque.groupBy({
      by: ["loteId"],
      where: { itemId },
      _sum: { quantidade: true },
    }),
  ]);
  const saldo = new Map(somas.map((s) => [s.loteId, s._sum.quantidade ?? 0]));
  return lotes.map((l) => ({ ...l, saldo: saldo.get(l.id) ?? 0 }));
}

function paraLoteSaldo(l: {
  id: string;
  validade: string;
  saldo: number;
  custoUnitarioCentavos: number;
  codigoLote: string | null;
}): LoteSaldo {
  return {
    id: l.id,
    validade: l.validade,
    saldo: l.saldo,
    custoUnitarioCentavos: l.custoUnitarioCentavos,
    codigoLote: l.codigoLote,
  };
}

// Baixa e estorno de entrega -----------------------------------------------------

/** Quantidade a baixar: a mesma para os dois itens, ou uma para cada. */
export type QuantidadesBaixa = number | { principal: number; bebida: number };

/**
 * Baixa FEFO do item principal e da bebida de uma entrega marcada como entregue.
 * Item sem nenhum lote cadastrado ainda nao e controlado no estoque e nao bloqueia.
 * Se algum item controlado nao tiver saldo utilizavel, nada e baixado. Com
 * `mensagemCurta`, o erro e "Estoque insuficiente de X: 120 disponíveis." (registro da
 * quantidade entregue); sem ela, inclui tambem a quantidade necessaria.
 */
export async function baixarEntrega(
  tx: Tx,
  entrega: { id: string; data: DataISO; itemPrincipalId: string; bebidaId: string },
  quantidades: QuantidadesBaixa,
  usuarioId: string,
  opcoes: { mensagemCurta?: boolean } = {},
): Promise<ResultadoEstoque> {
  const porItem =
    typeof quantidades === "number" ? { principal: quantidades, bebida: quantidades } : quantidades;
  const itens = await tx.item.findMany({
    where: { id: { in: [entrega.itemPrincipalId, entrega.bebidaId] } },
    select: { id: true, nome: true },
  });
  const nome = new Map(itens.map((i) => [i.id, i.nome]));
  const planos: Array<{ itemId: string; partes: Array<{ loteId: string; quantidade: number }> }> =
    [];
  const pedidos: Array<[string, number]> = [
    [entrega.itemPrincipalId, porItem.principal],
    [entrega.bebidaId, porItem.bebida],
  ];
  for (const [itemId, quantidade] of pedidos) {
    if (quantidade <= 0) continue;
    const lotes = await lotesComSaldo(itemId, tx);
    if (lotes.length === 0) continue;
    const baixa = planejarBaixa(lotes.map(paraLoteSaldo), quantidade, entrega.data);
    if (!baixa.ok) {
      const n = nome.get(itemId) ?? "item";
      return {
        ok: false,
        erro: opcoes.mensagemCurta
          ? `Estoque insuficiente de ${n}: ${formatarNumero(baixa.disponivel)} disponíveis.`
          : `Estoque insuficiente de ${n}: ${formatarNumero(baixa.disponivel)} disponíveis, ${formatarNumero(baixa.necessario)} necessários.`,
        faltaEstoque: { itemId, nome: n },
      };
    }
    planos.push({ itemId, partes: baixa.partes });
  }
  for (const plano of planos) {
    for (const parte of plano.partes) {
      await tx.movimentacaoEstoque.create({
        data: {
          loteId: parte.loteId,
          itemId: plano.itemId,
          tipo: "SAIDA_ENTREGA",
          quantidade: -parte.quantidade,
          data: entrega.data,
          entregaId: entrega.id,
          usuarioId,
        },
      });
    }
  }
  return { ok: true };
}

/** Desfaz a baixa de uma entrega: devolve aos mesmos lotes o que ainda nao foi estornado. */
export async function estornarEntrega(
  tx: Tx,
  entrega: { id: string; data: DataISO },
  usuarioId: string,
  motivo = "Entrega desmarcada",
): Promise<void> {
  const liquido = await tx.movimentacaoEstoque.groupBy({
    by: ["loteId", "itemId"],
    where: { entregaId: entrega.id, tipo: { in: ["SAIDA_ENTREGA", "ESTORNO"] } },
    _sum: { quantidade: true },
  });
  for (const l of liquido) {
    const devolver = -(l._sum.quantidade ?? 0);
    if (devolver <= 0) continue;
    await tx.movimentacaoEstoque.create({
      data: {
        loteId: l.loteId,
        itemId: l.itemId,
        tipo: "ESTORNO",
        quantidade: devolver,
        data: entrega.data,
        entregaId: entrega.id,
        motivo,
        usuarioId,
      },
    });
  }
}

/**
 * Saldo utilizavel de cada item numa data (lotes nao vencidos), somado ao que a propria
 * entrega ja baixou (numa correcao, isso volta antes da nova baixa). null = item sem
 * lote cadastrado (nao controlado, sem limite).
 */
export async function saldoParaEntrega(
  itemId: string,
  data: DataISO,
  entregaId: string | null,
  cliente: Tx | typeof db = db,
): Promise<number | null> {
  const lotes = await lotesComSaldo(itemId, cliente);
  if (lotes.length === 0) return null;
  const devolvido = entregaId
    ? await cliente.movimentacaoEstoque.groupBy({
        by: ["loteId"],
        where: { entregaId, itemId, tipo: { in: ["SAIDA_ENTREGA", "ESTORNO"] } },
        _sum: { quantidade: true },
      })
    : [];
  const volta = new Map(devolvido.map((d) => [d.loteId, -(d._sum.quantidade ?? 0)]));
  return lotes
    .filter((l) => l.validade >= data)
    .reduce((s, l) => s + Math.max(0, l.saldo + (volta.get(l.id) ?? 0)), 0);
}

// Recebimento --------------------------------------------------------------------

const data = z.string().refine(ehDataISO, "Data inválida.");
const id = z.string().min(1).max(64);
const texto = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);

export const schemaRecebimento = z.object({
  data,
  fornecedorId: id.nullable().optional(),
  novoFornecedor: texto(80),
  documento: texto(60),
  observacao: texto(200),
  linhas: z
    .array(
      z.object({
        itemId: id,
        quantidade: z
          .number()
          .int("Quantidade em unidades inteiras.")
          .min(1, "A quantidade precisa ser maior que 0.")
          .max(100_000, "Quantidade acima do limite."),
        validade: data,
        codigoLote: texto(40),
        custoUnitarioCentavos: z
          .number()
          .int()
          .min(0, "O custo não pode ser negativo.")
          .max(10_000_000, "Custo acima do limite."),
      }),
    )
    .min(1, "Inclua pelo menos um produto.")
    .max(50),
});

/**
 * Entrada de estoque: cada linha cria um lote (quantidade, validade, custo) e uma
 * movimentacao ENTRADA. Fecha o alerta de reposicao dos itens recebidos.
 */
export async function registrarRecebimento(
  entrada: unknown,
  usuarioId: string,
  hoje: DataISO = hojeNaEscola(),
): Promise<ResultadoEstoque> {
  const dados = schemaRecebimento.safeParse(entrada);
  if (!dados.success) {
    return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
  }
  const r = dados.data;
  if (r.data > hoje) return { ok: false, erro: "A data do recebimento não pode ser futura." };

  const ids = [...new Set(r.linhas.map((l) => l.itemId))];
  const itens = await db.item.findMany({ where: { id: { in: ids } } });
  if (itens.length !== ids.length) return { ok: false, erro: "Item não encontrado." };
  const inativo = itens.find((i) => !i.ativo);
  if (inativo) return { ok: false, erro: `${inativo.nome} está inativo.` };
  const porId = new Map(itens.map((i) => [i.id, i]));

  let fornecedorId = r.fornecedorId ?? null;
  if (fornecedorId && !(await db.fornecedor.findUnique({ where: { id: fornecedorId } }))) {
    return { ok: false, erro: "Fornecedor não encontrado." };
  }

  const recebimento = await db.$transaction(async (tx) => {
    if (!fornecedorId && r.novoFornecedor) {
      const existente = await tx.fornecedor.findUnique({ where: { nome: r.novoFornecedor } });
      fornecedorId =
        existente?.id ?? (await tx.fornecedor.create({ data: { nome: r.novoFornecedor } })).id;
    }
    const criado = await tx.recebimento.create({
      data: {
        data: r.data,
        fornecedorId,
        documento: r.documento,
        observacao: r.observacao,
        criadoPorId: usuarioId,
      },
    });
    for (const linha of r.linhas) {
      const lote = await tx.lote.create({
        data: {
          itemId: linha.itemId,
          recebimentoId: criado.id,
          codigoLote: linha.codigoLote,
          validade: linha.validade,
          quantidadeRecebida: linha.quantidade,
          custoUnitarioCentavos: linha.custoUnitarioCentavos,
        },
      });
      await tx.movimentacaoEstoque.create({
        data: {
          loteId: lote.id,
          itemId: linha.itemId,
          tipo: "ENTRADA",
          quantidade: linha.quantidade,
          data: r.data,
          usuarioId,
        },
      });
    }
    await tx.alertaEstoque.updateMany({
      where: { itemId: { in: ids }, tipo: "REPOSICAO", resolvidoEm: null },
      data: { resolvidoEm: new Date() },
    });
    return criado;
  });

  await registrarAuditoria("recebimento_registrado", {
    usuarioId,
    alvo: recebimento.id,
    detalhes: {
      data: r.data,
      linhas: r.linhas.map((l) => ({ item: porId.get(l.itemId)?.nome, quantidade: l.quantidade })),
    },
  });
  const primeira = r.linhas[0];
  const resto = r.linhas.length - 1;
  return {
    ok: true,
    mensagem:
      `Recebimento registrado: ${formatarNumero(primeira.quantidade)} ${porId.get(primeira.itemId)?.nome}` +
      (resto > 0 ? ` e mais ${resto} ${resto === 1 ? "item" : "itens"}.` : ""),
  };
}

export const schemaId = z.object({ id });

/**
 * Estorno de recebimento (so admin): movimentacao inversa do que entrou, sem apagar nada.
 * Se parte do recebimento ja foi usada, o estorno e recusado.
 */
export async function estornarRecebimento(
  entrada: unknown,
  usuarioId: string,
  hoje: DataISO = hojeNaEscola(),
): Promise<ResultadoEstoque> {
  const dados = schemaId.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados inválidos." };
  const recebimento = await db.recebimento.findUnique({
    where: { id: dados.data.id },
    include: { lotes: true },
  });
  if (!recebimento) return { ok: false, erro: "Recebimento não encontrado." };
  if (recebimento.estornado) return { ok: false, erro: "Este recebimento já foi estornado." };

  const somas = await db.movimentacaoEstoque.groupBy({
    by: ["loteId"],
    where: { loteId: { in: recebimento.lotes.map((l) => l.id) } },
    _sum: { quantidade: true },
  });
  const saldo = new Map(somas.map((s) => [s.loteId, s._sum.quantidade ?? 0]));
  const usado = recebimento.lotes.some((l) => (saldo.get(l.id) ?? 0) !== l.quantidadeRecebida);
  if (usado) {
    return {
      ok: false,
      erro: "Parte deste recebimento já foi usada ou descartada. Use o ajuste de estoque.",
    };
  }
  await db.$transaction(async (tx) => {
    for (const lote of recebimento.lotes) {
      await tx.movimentacaoEstoque.create({
        data: {
          loteId: lote.id,
          itemId: lote.itemId,
          tipo: "ESTORNO",
          quantidade: -lote.quantidadeRecebida,
          data: hoje,
          motivo: "Estorno de recebimento",
          usuarioId,
        },
      });
    }
    await tx.recebimento.update({ where: { id: recebimento.id }, data: { estornado: true } });
  });
  await registrarAuditoria("recebimento_estornado", { usuarioId, alvo: recebimento.id });
  return { ok: true, mensagem: "Recebimento estornado." };
}

// Descarte e ajuste ----------------------------------------------------------------

export const MOTIVOS_DESCARTE = {
  VENCIDO: "Vencido",
  AVARIADO: "Avariado",
  OUTRO: "Outro",
} as const;

export const schemaDescarte = z.object({
  loteId: id,
  /** Sem quantidade: descarta todo o saldo do lote. */
  quantidade: z.number().int().min(1).max(100_000).optional(),
  motivo: z.enum(["VENCIDO", "AVARIADO", "OUTRO"]),
  observacao: texto(200),
  ocorrenciaId: id.optional(),
});

/** Descarte por lote (vencido, avariado, outro). Nunca deixa o saldo negativo. */
export async function descartarLote(
  entrada: unknown,
  usuarioId: string,
  hoje: DataISO = hojeNaEscola(),
): Promise<ResultadoEstoque> {
  const dados = schemaDescarte.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados inválidos." };
  const { loteId, motivo, observacao, ocorrenciaId } = dados.data;
  // Saldo lido e baixa gravada na mesma transacao: dois descartes simultaneos do mesmo
  // lote (duas abas, clique duplo) nao conseguem deixar o saldo negativo.
  const r = await db.$transaction(async (tx) => {
    const lote = await tx.lote.findUnique({ where: { id: loteId }, include: { item: true } });
    if (!lote) return { ok: false as const, erro: "Lote não encontrado." };
    const soma = await tx.movimentacaoEstoque.aggregate({
      where: { loteId },
      _sum: { quantidade: true },
    });
    const saldo = soma._sum.quantidade ?? 0;
    const quantidade = dados.data.quantidade ?? saldo;
    if (saldo <= 0) return { ok: false as const, erro: "Este lote não tem saldo." };
    if (quantidade > saldo) {
      return { ok: false as const, erro: `O lote tem ${formatarNumero(saldo)} unidades.` };
    }
    await tx.movimentacaoEstoque.create({
      data: {
        loteId,
        itemId: lote.itemId,
        tipo: "DESCARTE",
        quantidade: -quantidade,
        data: hoje,
        motivo: [MOTIVOS_DESCARTE[motivo], observacao].filter(Boolean).join(": "),
        ocorrenciaId: ocorrenciaId ?? null,
        usuarioId,
      },
    });
    return { ok: true as const, lote, quantidade };
  });
  if (!r.ok) return r;
  const { lote, quantidade } = r;
  await registrarAuditoria("estoque_descarte", {
    usuarioId,
    alvo: loteId,
    detalhes: { item: lote.item.nome, quantidade, motivo, ocorrenciaId },
  });
  return {
    ok: true,
    mensagem: `Descartadas ${formatarNumero(quantidade)} unidades de ${lote.item.nome}${lote.codigoLote ? ` (lote ${lote.codigoLote})` : ""}.`,
  };
}

export const schemaAjuste = z.object({
  loteId: id,
  /** Com sinal: positivo soma, negativo tira. */
  quantidade: z
    .number()
    .int()
    .min(-100_000)
    .max(100_000)
    .refine((n) => n !== 0, "Informe uma quantidade diferente de zero."),
  motivo: z.string().trim().min(3, "Informe o motivo do ajuste.").max(200),
});

/** Ajuste de estoque (so admin), com motivo obrigatorio. Saldo nunca negativo. */
export async function ajustarEstoque(
  entrada: unknown,
  usuarioId: string,
  hoje: DataISO = hojeNaEscola(),
): Promise<ResultadoEstoque> {
  const dados = schemaAjuste.safeParse(entrada);
  if (!dados.success) {
    return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
  }
  const { loteId, quantidade, motivo } = dados.data;
  // Mesma transacao para ler o saldo e gravar o ajuste (ver descartarLote).
  const r = await db.$transaction(async (tx) => {
    const lote = await tx.lote.findUnique({ where: { id: loteId }, include: { item: true } });
    if (!lote) return { ok: false as const, erro: "Lote não encontrado." };
    const soma = await tx.movimentacaoEstoque.aggregate({
      where: { loteId },
      _sum: { quantidade: true },
    });
    const saldo = soma._sum.quantidade ?? 0;
    if (saldo + quantidade < 0) {
      return {
        ok: false as const,
        erro: `O ajuste deixaria o lote negativo (saldo ${formatarNumero(saldo)}).`,
      };
    }
    await tx.movimentacaoEstoque.create({
      data: {
        loteId,
        itemId: lote.itemId,
        tipo: "AJUSTE",
        quantidade,
        data: hoje,
        motivo,
        usuarioId,
      },
    });
    return { ok: true as const, lote };
  });
  if (!r.ok) return r;
  const { lote } = r;
  await registrarAuditoria("estoque_ajuste", {
    usuarioId,
    alvo: loteId,
    detalhes: { item: lote.item.nome, quantidade, motivo },
  });
  return { ok: true, mensagem: `Estoque de ${lote.item.nome} ajustado.` };
}

// Alerta de reposicao: "Marcar como solicitado" -------------------------------------

export const schemaSolicitado = z.object({ itemId: id });

export async function marcarSolicitado(
  entrada: unknown,
  usuario: { id: string; nome: string },
  agora: Date = new Date(),
): Promise<ResultadoEstoque> {
  const dados = schemaSolicitado.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados inválidos." };
  const { itemId } = dados.data;
  const item = await db.item.findUnique({ where: { id: itemId } });
  if (!item) return { ok: false, erro: "Item não encontrado." };
  const aberto = await db.alertaEstoque.findFirst({
    where: { itemId, tipo: "REPOSICAO", resolvidoEm: null },
  });
  if (aberto) {
    await db.alertaEstoque.update({
      where: { id: aberto.id },
      data: { solicitadoEm: agora, solicitadoPor: usuario.nome },
    });
  } else {
    await db.alertaEstoque.create({
      data: { itemId, tipo: "REPOSICAO", solicitadoEm: agora, solicitadoPor: usuario.nome },
    });
  }
  await registrarAuditoria("estoque_reposicao_solicitada", { usuarioId: usuario.id, alvo: itemId });
  return { ok: true, mensagem: `Reposição de ${item.nome} marcada como solicitada.` };
}
