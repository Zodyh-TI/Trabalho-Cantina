import { PDFDocument } from "pdf-lib";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hojeNaEscola, somarDias } from "@/domain/datas";
import {
  formatarMoeda,
  lerPreco,
  resumirPeriodo,
  ultimos7Dias,
  type CompraResumo,
} from "@/domain/fornecedores";
import { hashSenha } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  alterarFornecedor,
  comprasEntre,
  criarFornecedor,
  dadosFornecedores,
  excluirCompra,
  registrarCompra,
} from "@/server/fornecedores-service";
import { gerarRelatorioPdf } from "@/server/relatorio-pdf";

describe("dinheiro", () => {
  it("formata em reais com milhar e centavos", () => {
    expect(formatarMoeda(0)).toBe("R$ 0,00");
    expect(formatarMoeda(5)).toBe("R$ 0,05");
    expect(formatarMoeda(123456)).toBe("R$ 1.234,56");
    expect(formatarMoeda(100000000)).toBe("R$ 1.000.000,00");
    expect(formatarMoeda(-250)).toBe("-R$ 2,50");
  });

  it("le precos digitados em formatos comuns", () => {
    expect(lerPreco("2,50")).toBe(250);
    expect(lerPreco("2.50")).toBe(250);
    expect(lerPreco("R$ 1.234,5")).toBe(123450);
    expect(lerPreco("3")).toBe(300);
    expect(lerPreco("0,1")).toBe(10);
  });

  it("recusa precos invalidos, zerados ou com mais de 2 casas", () => {
    for (const s of ["", "abc", "0", "0,00", "-2", "2,555", "1,2,3"])
      expect(lerPreco(s)).toBeNull();
  });
});

describe("resumo do periodo", () => {
  const compras: CompraResumo[] = [
    {
      data: "2030-03-04",
      fornecedor: "Padaria",
      item: "Pão",
      quantidade: 100,
      precoUnitarioCentavos: 150,
    },
    {
      data: "2030-03-04",
      fornecedor: "Laticínios",
      item: "Vitamina",
      quantidade: 50,
      precoUnitarioCentavos: 320,
    },
    {
      data: "2030-03-06",
      fornecedor: "Padaria",
      item: "Pão",
      quantidade: 80,
      precoUnitarioCentavos: 160,
    },
    // Fora do periodo: ignorada.
    {
      data: "2030-03-01",
      fornecedor: "Padaria",
      item: "Pão",
      quantidade: 999,
      precoUnitarioCentavos: 999,
    },
  ];
  const r = resumirPeriodo(compras, "2030-03-04", "2030-03-10");

  it("soma total, unidades e lancamentos so do periodo", () => {
    expect(r.totalCentavos).toBe(15000 + 16000 + 12800);
    expect(r.quantidade).toBe(230);
    expect(r.lancamentos).toBe(3);
  });

  it("tem um ponto por dia, inclusive dias sem compra", () => {
    expect(r.porDia).toHaveLength(7);
    expect(r.porDia.map((d) => d.totalCentavos)).toEqual([31000, 0, 12800, 0, 0, 0, 0]);
  });

  it("agrupa por fornecedor e item, com preco medio ponderado", () => {
    expect(r.porFornecedor.map((f) => [f.nome, f.totalCentavos])).toEqual([
      ["Padaria", 27800],
      ["Laticínios", 16000],
    ]);
    const pao = r.porItem.find((i) => i.nome === "Pão")!;
    expect(pao.quantidade).toBe(180);
    expect(pao.precoMedioCentavos).toBe(Math.round(27800 / 180));
  });

  it("ultimos 7 dias incluem hoje", () => {
    expect(ultimos7Dias("2030-03-10")).toEqual({ inicio: "2030-03-04", fim: "2030-03-10" });
  });
});

describe("servico de fornecedores", () => {
  let usuarioId: string;
  let itemId: string;
  const hoje = hojeNaEscola();

  beforeAll(async () => {
    const u = await db.usuario.upsert({
      where: { email: "fornecedores@ifsp.edu.br" },
      update: {},
      create: {
        email: "fornecedores@ifsp.edu.br",
        nome: "Compras",
        senhaHash: await hashSenha("senha-inicial-1"),
      },
    });
    usuarioId = u.id;
    const item = await db.item.upsert({
      where: { nome: "Pão com carne" },
      update: {},
      create: { nome: "Pão com carne", categoria: "LANCHE" },
    });
    itemId = item.id;
  });

  beforeEach(async () => {
    await db.compra.deleteMany();
    await db.fornecedor.deleteMany();
  });

  const fornecedor = async (nome = "Padaria Central") => {
    expect(await criarFornecedor({ nome, cnpj: "12.345.678/0001-90" }, usuarioId)).toMatchObject({
      ok: true,
    });
    return (await db.fornecedor.findUniqueOrThrow({ where: { nome } })).id;
  };

  it("cadastra fornecedor guardando o CNPJ so com digitos e recusa nome repetido", async () => {
    await fornecedor();
    expect((await db.fornecedor.findFirstOrThrow()).cnpj).toBe("12345678000190");
    expect(await criarFornecedor({ nome: "Padaria Central" }, usuarioId)).toEqual({
      ok: false,
      erro: "Já existe um fornecedor com esse nome.",
    });
    expect((await criarFornecedor({ nome: "Outra", cnpj: "123" }, usuarioId)).ok).toBe(false);
  });

  it("registra cobranca e valida quantidade, preco, data e fornecedor ativo", async () => {
    const fornecedorId = await fornecedor();
    const base = { data: hoje, fornecedorId, itemId, quantidade: 120, precoUnitarioCentavos: 275 };
    expect(await registrarCompra(base, usuarioId)).toMatchObject({ ok: true });

    expect((await registrarCompra({ ...base, quantidade: 0 }, usuarioId)).ok).toBe(false);
    expect((await registrarCompra({ ...base, quantidade: 1.5 }, usuarioId)).ok).toBe(false);
    expect((await registrarCompra({ ...base, precoUnitarioCentavos: 0 }, usuarioId)).ok).toBe(
      false,
    );
    expect(await registrarCompra({ ...base, data: somarDias(hoje, 1) }, usuarioId)).toEqual({
      ok: false,
      erro: "A data não pode estar no futuro.",
    });

    await alterarFornecedor({ id: fornecedorId, ativo: false }, usuarioId);
    expect(await registrarCompra(base, usuarioId)).toEqual({
      ok: false,
      erro: "Fornecedor inativo ou inexistente.",
    });

    const compras = await comprasEntre(hoje, hoje);
    expect(compras).toHaveLength(1);
    expect(compras[0]).toMatchObject({ quantidade: 120, precoUnitarioCentavos: 275 });
  });

  it("exclui lancamento e grava auditoria", async () => {
    const fornecedorId = await fornecedor();
    await registrarCompra(
      { data: hoje, fornecedorId, itemId, quantidade: 10, precoUnitarioCentavos: 100 },
      usuarioId,
    );
    const [compra] = await comprasEntre(hoje, hoje);
    expect(await excluirCompra({ id: compra.id }, usuarioId)).toMatchObject({ ok: true });
    expect(await comprasEntre(hoje, hoje)).toHaveLength(0);
    const acoes = await db.auditoria.findMany({ where: { alvo: compra.id } });
    expect(acoes.map((a) => a.acao).sort()).toEqual(["compra_excluida", "compra_registrada"]);
  });

  it("dados da tela somam os ultimos 7 dias e o total de 30 dias por fornecedor", async () => {
    const fornecedorId = await fornecedor();
    const lancar = (data: string, quantidade: number) =>
      registrarCompra(
        { data, fornecedorId, itemId, quantidade, precoUnitarioCentavos: 200 },
        usuarioId,
      );
    await lancar(hoje, 10);
    await lancar(somarDias(hoje, -6), 5);
    await lancar(somarDias(hoje, -7), 100); // fora dos 7 dias, dentro dos 30
    const dados = await dadosFornecedores(hoje);
    expect(dados.semana.totalCentavos).toBe(3000);
    expect(dados.semanaAnterior.totalCentavos).toBe(20000);
    expect(dados.fornecedores[0].total30DiasCentavos).toBe(23000);
  });
});

describe("relatorio em PDF", () => {
  const resumoVazio = resumirPeriodo([], "2030-03-04", "2030-03-10");
  const base = {
    anterior: resumoVazio,
    entregas: { realizadas: 4, letivos: 5, canceladas: 1 },
    geradoPor: "Luis",
    geradoEm: new Date("2030-03-10T15:00:00Z"),
  };

  it("gera um PDF valido mesmo sem cobrancas", async () => {
    const bytes = await gerarRelatorioPdf({ ...base, resumo: resumoVazio, compras: [] });
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getTitle()).toContain("04/03/2030 a 10/03/2030");
  });

  it("quebra em varias paginas e aceita nomes com caracteres fora do WinAnsi", async () => {
    const compras = Array.from({ length: 60 }, (_, i) => ({
      id: String(i),
      data: somarDias("2030-03-04", i % 7),
      fornecedor: i % 2 ? "Distribuidora São João Ltda." : "Padaria \u{1F35E} Central",
      item: "Suco de uva de soja",
      quantidade: 10 + i,
      precoUnitarioCentavos: 199,
      observacao: null,
    }));
    const bytes = await gerarRelatorioPdf({
      ...base,
      resumo: resumirPeriodo(compras, "2030-03-04", "2030-03-10"),
      compras,
    });
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBeGreaterThan(1);
  });
});
