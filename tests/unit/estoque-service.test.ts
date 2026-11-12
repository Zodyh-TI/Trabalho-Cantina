import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashSenha } from "@/lib/auth";
import { db } from "@/lib/db";
import { alterarStatus } from "@/server/cardapio-service";
import {
  ajustarEstoque,
  descartarLote,
  estornarRecebimento,
  lotesComSaldo,
  marcarSolicitado,
  registrarRecebimento,
} from "@/server/estoque-service";
import { situacaoEstoque } from "@/server/estoque-consultas";

// Junho de 2032, longe de outros testes. 07/06/2032 e segunda-feira.
const SEG = "2032-06-07";
const HOJE = "2032-06-07";
let usuario: { id: string; nome: string };
let lanche: string;
let suco: string;

beforeAll(async () => {
  const u = await db.usuario.upsert({
    where: { email: "estoque@ifsp.edu.br" },
    update: {},
    create: {
      email: "estoque@ifsp.edu.br",
      nome: "Estoque",
      senhaHash: await hashSenha("senha-inicial-1"),
      papel: "ADMIN",
    },
  });
  usuario = { id: u.id, nome: u.nome };
  lanche = (
    await db.item.upsert({
      where: { nome: "Lanche estoque teste" },
      update: { ativo: true },
      create: { nome: "Lanche estoque teste", categoria: "LANCHE", custoReferenciaCentavos: 300 },
    })
  ).id;
  suco = (
    await db.item.upsert({
      where: { nome: "Suco estoque teste" },
      update: { ativo: true },
      create: { nome: "Suco estoque teste", categoria: "BEBIDA", custoReferenciaCentavos: 150 },
    })
  ).id;
});

beforeEach(async () => {
  const ids = [lanche, suco];
  await db.movimentacaoEstoque.deleteMany({ where: { itemId: { in: ids } } });
  await db.alertaEstoque.deleteMany({ where: { itemId: { in: ids } } });
  const recebimentos = await db.lote.findMany({
    where: { itemId: { in: ids } },
    select: { recebimentoId: true },
  });
  await db.lote.deleteMany({ where: { itemId: { in: ids } } });
  await db.recebimento.deleteMany({
    where: { id: { in: recebimentos.map((r) => r.recebimentoId) } },
  });
  await db.entrega.deleteMany({ where: { data: { gte: "2032-01-01", lte: "2032-12-31" } } });
  await db.configuracao.deleteMany();
});

const receber = (
  itemId: string,
  quantidade: number,
  validade: string,
  custo = 100,
  data = "2032-06-01",
) =>
  registrarRecebimento(
    {
      data,
      linhas: [
        {
          itemId,
          quantidade,
          validade,
          custoUnitarioCentavos: custo,
          codigoLote: `L${quantidade}`,
        },
      ],
    },
    usuario.id,
    HOJE,
  );

const saldo = async (itemId: string) =>
  (await lotesComSaldo(itemId)).reduce((s, l) => s + l.saldo, 0);

const entregaHoje = () =>
  db.entrega.create({
    data: {
      data: SEG,
      itemPrincipalId: lanche,
      bebidaId: suco,
      criadoPorId: usuario.id,
      quantidade: 300,
    },
  });

describe("recebimento", () => {
  it("cria lote e entrada; mensagem com quantidade e item", async () => {
    const r = await receber(suco, 500, "2032-09-01", 150);
    expect(r).toEqual({ ok: true, mensagem: "Recebimento registrado: 500 Suco estoque teste" });
    expect(await saldo(suco)).toBe(500);
  });

  it("recusa data futura, item inativo e linha sem quantidade", async () => {
    expect((await receber(suco, 10, "2032-09-01", 1, "2032-06-08")).ok).toBe(false);
    expect((await receber(suco, 0, "2032-09-01")).ok).toBe(false);
    await db.item.update({ where: { id: suco }, data: { ativo: false } });
    expect(await receber(suco, 10, "2032-09-01")).toEqual({
      ok: false,
      erro: "Suco estoque teste está inativo.",
    });
    await db.item.update({ where: { id: suco }, data: { ativo: true } });
  });

  it("cria fornecedor novo pelo nome e fecha o alerta de reposicao", async () => {
    await marcarSolicitado({ itemId: suco }, usuario);
    const r = await registrarRecebimento(
      {
        data: "2032-06-01",
        novoFornecedor: "Fornecedor teste estoque",
        documento: "NF 1",
        linhas: [{ itemId: suco, quantidade: 5, validade: "2032-07-01", custoUnitarioCentavos: 0 }],
      },
      usuario.id,
      HOJE,
    );
    expect(r.ok).toBe(true);
    expect(
      await db.fornecedor.findUnique({ where: { nome: "Fornecedor teste estoque" } }),
    ).not.toBeNull();
    expect(await db.alertaEstoque.count({ where: { itemId: suco, resolvidoEm: null } })).toBe(0);
  });
});

describe("baixa automatica ao marcar entregue", () => {
  it("baixa FEFO o principal e a bebida; desmarcar estorna nos mesmos lotes", async () => {
    await receber(suco, 200, "2032-06-20");
    await receber(suco, 400, "2032-08-01");
    await receber(lanche, 300, "2032-06-30");
    await entregaHoje();
    expect(await alterarStatus({ data: SEG, status: "ENTREGUE" }, usuario.id, HOJE)).toEqual({
      ok: true,
    });
    const lotes = await lotesComSaldo(suco);
    // O lote que vence antes (20/06) sai primeiro e inteiro; o resto vem do outro.
    expect(lotes.map((l) => [l.validade, l.saldo])).toEqual([
      ["2032-06-20", 0],
      ["2032-08-01", 300],
    ]);
    expect(await saldo(lanche)).toBe(0);
    expect(await alterarStatus({ data: SEG, status: "PLANEJADA" }, usuario.id, HOJE)).toEqual({
      ok: true,
    });
    expect((await lotesComSaldo(suco)).map((l) => l.saldo)).toEqual([200, 400]);
    expect(await saldo(lanche)).toBe(300);
  });

  it("bloqueia com estoque insuficiente sem baixar nada; lote vencido nao conta", async () => {
    await receber(suco, 1000, "2032-06-01");
    await receber(suco, 120, "2032-09-01");
    await receber(lanche, 500, "2032-09-01");
    await entregaHoje();
    const r = await alterarStatus({ data: SEG, status: "ENTREGUE" }, usuario.id, HOJE);
    expect(r).toEqual({
      ok: false,
      erro: "Estoque insuficiente de Suco estoque teste: 120 disponíveis, 300 necessários.",
      faltaEstoque: { itemId: suco, nome: "Suco estoque teste" },
    });
    expect(await saldo(lanche)).toBe(500);
    expect((await db.entrega.findUnique({ where: { data: SEG } }))?.status).toBe("PLANEJADA");
  });

  it("item sem nenhum lote ainda nao e controlado e nao bloqueia", async () => {
    await receber(lanche, 300, "2032-09-01");
    await entregaHoje();
    expect((await alterarStatus({ data: SEG, status: "ENTREGUE" }, usuario.id, HOJE)).ok).toBe(
      true,
    );
    expect(await saldo(lanche)).toBe(0);
  });

  it("mudar a quantidade de uma entrega ja entregue refaz a baixa", async () => {
    await receber(suco, 1000, "2032-09-01");
    await receber(lanche, 1000, "2032-09-01");
    await entregaHoje();
    await alterarStatus({ data: SEG, status: "ENTREGUE" }, usuario.id, HOJE);
    await alterarStatus({ data: SEG, status: "ENTREGUE", quantidade: 250 }, usuario.id, HOJE);
    expect(await saldo(suco)).toBe(750);
  });
});

describe("estorno, descarte e ajuste", () => {
  it("estorno de recebimento intacto gera movimentacao inversa; usado e recusado", async () => {
    await receber(suco, 100, "2032-09-01");
    const rec = await db.recebimento.findFirstOrThrow({
      where: { lotes: { some: { itemId: suco } } },
    });
    expect(await estornarRecebimento({ id: rec.id }, usuario.id, HOJE)).toEqual({
      ok: true,
      mensagem: "Recebimento estornado.",
    });
    expect(await saldo(suco)).toBe(0);
    expect((await estornarRecebimento({ id: rec.id }, usuario.id, HOJE)).ok).toBe(false);
    await receber(suco, 100, "2032-09-01");
    const outro = await db.recebimento.findFirstOrThrow({
      where: { estornado: false, lotes: { some: { itemId: suco } } },
      include: { lotes: true },
    });
    await descartarLote(
      { loteId: outro.lotes[0].id, quantidade: 10, motivo: "AVARIADO" },
      usuario.id,
      HOJE,
    );
    expect((await estornarRecebimento({ id: outro.id }, usuario.id, HOJE)).ok).toBe(false);
  });

  it("descarte nunca passa do saldo; sem quantidade descarta tudo", async () => {
    await receber(suco, 80, "2032-05-01");
    const lote = (await lotesComSaldo(suco))[0];
    expect(
      (
        await descartarLote(
          { loteId: lote.id, quantidade: 81, motivo: "VENCIDO" },
          usuario.id,
          HOJE,
        )
      ).ok,
    ).toBe(false);
    expect(await descartarLote({ loteId: lote.id, motivo: "VENCIDO" }, usuario.id, HOJE)).toEqual({
      ok: true,
      mensagem: "Descartadas 80 unidades de Suco estoque teste (lote L80).",
    });
    expect((await descartarLote({ loteId: lote.id, motivo: "VENCIDO" }, usuario.id, HOJE)).ok).toBe(
      false,
    );
  });

  it("ajuste exige motivo e nao deixa negativo", async () => {
    await receber(suco, 50, "2032-09-01");
    const lote = (await lotesComSaldo(suco))[0];
    expect(
      (await ajustarEstoque({ loteId: lote.id, quantidade: -10, motivo: "" }, usuario.id, HOJE)).ok,
    ).toBe(false);
    expect(
      (
        await ajustarEstoque(
          { loteId: lote.id, quantidade: -51, motivo: "Contagem" },
          usuario.id,
          HOJE,
        )
      ).ok,
    ).toBe(false);
    expect(
      (
        await ajustarEstoque(
          { loteId: lote.id, quantidade: 5, motivo: "Contagem" },
          usuario.id,
          HOJE,
        )
      ).ok,
    ).toBe(true);
    expect(await saldo(suco)).toBe(55);
  });
});

describe("situacao do estoque", () => {
  it("projeta ruptura, avisa reposicao e some depois de marcar como solicitado", async () => {
    await receber(suco, 500, "2032-12-01");
    // Cardapio planejado dos proximos 30 dias uteis com o suco, 25 alunos por dia.
    let d = new Date(`${SEG}T00:00:00Z`);
    for (let n = 0; n < 30;) {
      d = new Date(d.getTime() + 86_400_000);
      if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
      await db.entrega.create({
        data: {
          data: d.toISOString().slice(0, 10),
          itemPrincipalId: lanche,
          bebidaId: suco,
          criadoPorId: usuario.id,
          quantidade: 25,
        },
      });
      n++;
    }
    const antes = await situacaoEstoque(HOJE);
    const linha = antes.linhas.find((l) => l.id === suco)!;
    expect(linha.controlado).toBe(true);
    expect(linha.estimada).toBe(true);
    // 500 / 25 = 20 dias letivos cobertos; ruptura no 21o (06/07/2032).
    expect(linha.cobertura).toBe(20);
    expect(linha.ruptura).toBe("2032-07-06");
    expect(linha.aviso).toBe("AVISO");
    expect(antes.alertas.some((a) => a.id === `reposicao-${suco}`)).toBe(true);
    await marcarSolicitado({ itemId: suco }, usuario, new Date(`${HOJE}T12:00:00Z`));
    const depois = await situacaoEstoque(HOJE);
    expect(depois.linhas.find((l) => l.id === suco)!.aviso).toBe("SOLICITADO");
    expect(depois.alertas.some((a) => a.id === `reposicao-${suco}`)).toBe(false);
  });
});
