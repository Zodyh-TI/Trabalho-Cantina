import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashSenha } from "@/lib/auth";
import { db } from "@/lib/db";
import { alterarStatus } from "@/server/cardapio-service";
import { dadosRegistroEntrega, registrarEntrega } from "@/server/entrega-service";
import { lotesComSaldo, registrarRecebimento } from "@/server/estoque-service";

// Agosto de 2033, longe de outros testes. 01/08/2033 e segunda-feira.
const HOJE = "2033-08-03";
const ONTEM = "2033-08-02";
const AMANHA = "2033-08-04";
let admin: { id: string; papel: string };
let operador: { id: string; papel: string };
let lanche: string;
let suco: string;

async function usuario(email: string, papel: "ADMIN" | "OPERADOR") {
  const u = await db.usuario.upsert({
    where: { email },
    update: { papel },
    create: { email, nome: email, senhaHash: await hashSenha("senha-inicial-1"), papel },
  });
  return { id: u.id, papel };
}

beforeAll(async () => {
  admin = await usuario("entrega-admin@ifsp.edu.br", "ADMIN");
  operador = await usuario("entrega-operador@ifsp.edu.br", "OPERADOR");
  lanche = (
    await db.item.upsert({
      where: { nome: "Lanche entrega teste" },
      update: { ativo: true },
      create: { nome: "Lanche entrega teste", categoria: "LANCHE", custoReferenciaCentavos: 300 },
    })
  ).id;
  suco = (
    await db.item.upsert({
      where: { nome: "Suco de laranja entrega teste" },
      update: { ativo: true },
      create: {
        nome: "Suco de laranja entrega teste",
        categoria: "BEBIDA",
        custoReferenciaCentavos: 150,
      },
    })
  ).id;
});

beforeEach(async () => {
  const ids = [lanche, suco];
  await db.movimentacaoEstoque.deleteMany({ where: { itemId: { in: ids } } });
  const lotes = await db.lote.findMany({
    where: { itemId: { in: ids } },
    select: { recebimentoId: true },
  });
  await db.lote.deleteMany({ where: { itemId: { in: ids } } });
  await db.recebimento.deleteMany({ where: { id: { in: lotes.map((l) => l.recebimentoId) } } });
  await db.entrega.deleteMany({ where: { data: { gte: "2033-01-01", lte: "2033-12-31" } } });
  await db.configuracao.deleteMany();
});

const receber = (itemId: string, quantidade: number, validade = "2033-12-31") =>
  registrarRecebimento(
    {
      data: "2033-07-20",
      linhas: [{ itemId, quantidade, validade, custoUnitarioCentavos: 100 }],
    },
    admin.id,
    HOJE,
  );

const entrega = (data: string) =>
  db.entrega.create({
    data: { data, itemPrincipalId: lanche, bebidaId: suco, criadoPorId: admin.id, quantidade: 300 },
  });

const saldo = async (itemId: string) =>
  (await lotesComSaldo(itemId)).reduce((s, l) => s + l.saldo, 0);

describe("registrar a quantidade entregue", () => {
  it("baixa as quantidades informadas, nao a planejada, e mostra a diferenca", async () => {
    await receber(lanche, 1000);
    await receber(suco, 1000);
    await entrega(HOJE);
    const r = await registrarEntrega(
      { data: HOJE, quantidadePrincipal: 285, quantidadeBebida: 290 },
      operador,
      HOJE,
    );
    expect(r).toEqual({
      ok: true,
      mensagem: "Entrega de 03/08 registrada. Entregues 285 de 300 planejados.",
    });
    expect(await saldo(lanche)).toBe(715);
    expect(await saldo(suco)).toBe(710);
    const salva = await db.entrega.findUnique({ where: { data: HOJE } });
    expect(salva).toMatchObject({
      status: "ENTREGUE",
      quantidade: 300,
      quantidadePrincipal: 285,
      quantidadeBebida: 290,
    });
    const auditoria = await db.auditoria.findFirst({
      where: { acao: "entrega_registrada", alvo: HOJE },
    });
    expect(auditoria).not.toBeNull();
  });

  it("corrigir de 300 para 280 estorna nos mesmos lotes e baixa de novo, com motivo", async () => {
    await receber(lanche, 200, "2033-09-01");
    await receber(lanche, 500, "2033-10-01");
    await receber(suco, 1000);
    await entrega(HOJE);
    await registrarEntrega(
      { data: HOJE, quantidadePrincipal: 300, quantidadeBebida: 300 },
      operador,
      HOJE,
    );
    expect(await saldo(lanche)).toBe(400);

    const semMotivo = await registrarEntrega(
      { data: HOJE, quantidadePrincipal: 280, quantidadeBebida: 300 },
      operador,
      HOJE,
    );
    expect(semMotivo).toEqual({ ok: false, erro: "Informe o motivo da correção." });

    const r = await registrarEntrega(
      { data: HOJE, quantidadePrincipal: 280, quantidadeBebida: 300, motivo: "Contagem refeita" },
      operador,
      HOJE,
    );
    expect(r.ok).toBe(true);
    expect(await saldo(lanche)).toBe(420);
    expect(await saldo(suco)).toBe(700);

    const entregaSalva = await db.entrega.findUnique({ where: { data: HOJE } });
    const movimentos = await db.movimentacaoEstoque.findMany({
      where: { entregaId: entregaSalva!.id, itemId: lanche },
      include: { lote: true },
      orderBy: { criadoEm: "asc" },
    });
    // 1a baixa: 200 do lote que vence antes + 100 do outro. Estorno nos mesmos lotes.
    const estornos = movimentos.filter((m) => m.tipo === "ESTORNO");
    expect(estornos.map((m) => [m.lote.validade, m.quantidade]).sort()).toEqual([
      ["2033-09-01", 200],
      ["2033-10-01", 100],
    ]);
    expect(estornos[0].motivo).toBe("Correção de quantidade: Contagem refeita");
    const liquido = movimentos.reduce((s, m) => s + m.quantidade, 0);
    expect(liquido).toBe(-280);
    expect(entregaSalva).toMatchObject({ quantidadePrincipal: 280, quantidadeBebida: 300 });
    expect(
      await db.auditoria.findFirst({ where: { acao: "entrega_corrigida", alvo: HOJE } }),
    ).not.toBeNull();
  });

  it("bloqueia acima do saldo sem baixar nada", async () => {
    await receber(lanche, 1000);
    await receber(suco, 120);
    await entrega(HOJE);
    const r = await registrarEntrega(
      { data: HOJE, quantidadePrincipal: 300, quantidadeBebida: 300 },
      operador,
      HOJE,
    );
    expect(r).toEqual({
      ok: false,
      erro: "Estoque insuficiente de Suco de laranja entrega teste: 120 disponíveis.",
      faltaEstoque: { itemId: suco, nome: "Suco de laranja entrega teste" },
    });
    expect(await saldo(lanche)).toBe(1000);
    expect((await db.entrega.findUnique({ where: { data: HOJE } }))?.status).toBe("PLANEJADA");
  });

  it("aceita zero e valida inteiros", async () => {
    await receber(lanche, 100);
    await receber(suco, 100);
    await entrega(HOJE);
    const negativo = await registrarEntrega(
      { data: HOJE, quantidadePrincipal: -1, quantidadeBebida: 0 },
      operador,
      HOJE,
    );
    expect(negativo.ok).toBe(false);
    const fracao = await registrarEntrega(
      { data: HOJE, quantidadePrincipal: 1.5, quantidadeBebida: 0 },
      operador,
      HOJE,
    );
    expect(fracao.ok).toBe(false);
    const zero = await registrarEntrega(
      { data: HOJE, quantidadePrincipal: 0, quantidadeBebida: 0 },
      operador,
      HOJE,
    );
    expect(zero.ok).toBe(true);
    expect(await saldo(lanche)).toBe(100);
  });

  it("operador so registra hoje; admin corrige dias anteriores; ninguem registra o futuro", async () => {
    await receber(lanche, 2000);
    await receber(suco, 2000);
    await entrega(ONTEM);
    await entrega(AMANHA);
    expect(
      await registrarEntrega(
        { data: ONTEM, quantidadePrincipal: 300, quantidadeBebida: 300 },
        operador,
        HOJE,
      ),
    ).toEqual({ ok: false, erro: "Apenas administradores corrigem entregas de dias anteriores." });
    expect(
      (
        await registrarEntrega(
          { data: ONTEM, quantidadePrincipal: 300, quantidadeBebida: 300 },
          admin,
          HOJE,
        )
      ).ok,
    ).toBe(true);
    for (const quem of [operador, admin]) {
      expect(
        await registrarEntrega(
          { data: AMANHA, quantidadePrincipal: 300, quantidadeBebida: 300 },
          quem,
          HOJE,
        ),
      ).toEqual({ ok: false, erro: "Não é possível registrar uma entrega futura." });
    }
  });

  it("marcar entregue pelo atalho grava a quantidade planejada; desmarcar limpa", async () => {
    await receber(lanche, 1000);
    await receber(suco, 1000);
    await entrega(HOJE);
    await alterarStatus({ data: HOJE, status: "ENTREGUE" }, admin.id, HOJE);
    expect(await db.entrega.findUnique({ where: { data: HOJE } })).toMatchObject({
      quantidadePrincipal: 300,
      quantidadeBebida: 300,
    });
    await alterarStatus({ data: HOJE, status: "PLANEJADA" }, admin.id, HOJE);
    expect(await db.entrega.findUnique({ where: { data: HOJE } })).toMatchObject({
      quantidadePrincipal: null,
      quantidadeBebida: null,
    });
  });

  it("dados do modal: planejada, saldo disponivel incluindo o que a propria entrega baixou", async () => {
    await receber(lanche, 1000);
    await receber(suco, 400);
    await entrega(HOJE);
    await registrarEntrega(
      { data: HOJE, quantidadePrincipal: 300, quantidadeBebida: 300 },
      operador,
      HOJE,
    );
    const dados = (await dadosRegistroEntrega([HOJE]))[HOJE];
    expect(dados).toMatchObject({
      status: "ENTREGUE",
      planejada: 300,
      quantidadePrincipal: 300,
      quantidadeBebida: 300,
      saldoPrincipal: 1000,
      saldoBebida: 400,
    });
  });
});
