import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CATALOGO_INICIAL } from "@/domain/catalogo";
import { hashSenha } from "@/lib/auth";
import { db } from "@/lib/db";
import { atualizarItem, criarItem } from "@/server/cadastros-service";
import {
  definirReposicao,
  previaDia,
  registrarFeriadoNaoPrevisto,
} from "@/server/calendario-service";
import { salvarAnoLetivo, salvarConfiguracoes } from "@/server/configuracoes-service";
import { carregarCalendario, carregarConfiguracao, resumoDoAno } from "@/server/consultas";

// Marco de 2031: longe dos dados de outros testes. 03/03/2031 e segunda-feira.
const SEG = "2031-03-03";
const QUA = "2031-03-05";
const SAB = "2031-03-08";
let usuarioId: string;
const id: Record<string, string> = {};

beforeAll(async () => {
  const u = await db.usuario.upsert({
    where: { email: "calendario@ifsp.edu.br" },
    update: {},
    create: {
      email: "calendario@ifsp.edu.br",
      nome: "Calendario",
      senhaHash: await hashSenha("senha-inicial-1"),
      papel: "ADMIN",
    },
  });
  usuarioId = u.id;
  for (const item of CATALOGO_INICIAL) {
    const salvo = await db.item.upsert({ where: { nome: item.nome }, update: item, create: item });
    id[item.nome] = salvo.id;
  }
});

beforeEach(async () => {
  await db.entrega.deleteMany({ where: { data: { gte: "2031-01-01", lte: "2031-12-31" } } });
  await db.diaLetivo.deleteMany({ where: { data: { gte: "2031-01-01", lte: "2031-12-31" } } });
  await db.anoLetivo.deleteMany({ where: { ano: 2031 } });
});

const entrega = (data: string, status: "PLANEJADA" | "ENTREGUE" = "PLANEJADA") =>
  db.entrega.create({
    data: {
      data,
      itemPrincipalId: id["Empadinha"],
      bebidaId: id["Suco de uva"],
      status,
      criadoPorId: usuarioId,
    },
  });

describe("feriado nao previsto", () => {
  it("cancela a entrega planejada, marca NAO_PREVISTO e baixa o contador", async () => {
    await salvarAnoLetivo({ inicio: SEG, fim: "2031-03-07", metaDias: 5 }, usuarioId);
    await entrega(QUA);
    expect(await previaDia({ data: QUA })).toEqual({
      letivo: true,
      entrega: { resumo: "Empadinha + Suco de uva", status: "PLANEJADA" },
    });
    const r = await registrarFeriadoNaoPrevisto(
      { data: QUA, motivo: "PONTO_FACULTATIVO", observacao: "Decreto" },
      usuarioId,
    );
    expect(r).toEqual({
      ok: true,
      mensagem:
        "Ponto facultativo cadastrado em 05/03. A entrega planejada foi cancelada. 4 de 5 dias letivos. Falta 1 dia para a meta de 5.",
    });
    expect(await db.entrega.findUnique({ where: { data: QUA } })).toBeNull();
    const dia = await db.diaLetivo.findUnique({ where: { data: QUA } });
    expect(dia).toMatchObject({ letivo: false, tipo: "NAO_PREVISTO", motivo: "PONTO_FACULTATIVO" });
    const resumo = await resumoDoAno("2031-03-03");
    expect(resumo?.resumo.planejados).toBe(4);
  });

  it("bloqueia quando a entrega ja foi feita e quando o dia nao e letivo", async () => {
    await entrega(QUA, "ENTREGUE");
    const r = await registrarFeriadoNaoPrevisto({ data: QUA, motivo: "OUTRO" }, usuarioId);
    expect(r.ok).toBe(false);
    expect(await db.entrega.findUnique({ where: { data: QUA } })).not.toBeNull();
    expect((await registrarFeriadoNaoPrevisto({ data: SAB, motivo: "OUTRO" }, usuarioId)).ok).toBe(
      false,
    );
    expect(await registrarFeriadoNaoPrevisto({ data: "x", motivo: "OUTRO" }, usuarioId)).toEqual({
      ok: false,
      erro: "Dados inválidos.",
    });
  });
});

describe("reposicao em sabado", () => {
  it("marca o sabado como letivo com lanche e entra no calendario do dominio", async () => {
    const r = await definirReposicao({ data: SAB, ativo: true, tipoEntrega: "LANCHE" }, usuarioId);
    expect(r.ok).toBe(true);
    expect((await carregarCalendario(SAB, SAB))[SAB]).toBe("LANCHE");
    expect(await previaDia({ data: SAB })).toEqual({ letivo: false, entrega: null });
    await definirReposicao({ data: SAB, ativo: false }, usuarioId);
    expect(await carregarCalendario(SAB, SAB)).toEqual({});
  });

  it("so em sabado e com tipo de entrega", async () => {
    expect(
      (await definirReposicao({ data: SEG, ativo: true, tipoEntrega: "LANCHE" }, usuarioId)).ok,
    ).toBe(false);
    expect(await definirReposicao({ data: SAB, ativo: true }, usuarioId)).toEqual({
      ok: false,
      erro: "Escolha se o sábado tem lanche ou biscoito.",
    });
  });
});

describe("contador de dias letivos com reposicao", () => {
  it("sabado de reposicao sobe o total e desfazer volta, sem contador gravado", async () => {
    // 03/03 a 14/03/2031: 10 dias uteis; meta 11.
    await salvarAnoLetivo({ inicio: SEG, fim: "2031-03-14", metaDias: 11 }, usuarioId);
    const antes = (await resumoDoAno("2031-03-01"))!.resumo;
    expect(antes.planejados).toBe(10);
    expect(antes.faltamParaMeta).toBe(1);

    await definirReposicao({ data: SAB, ativo: true, tipoEntrega: "LANCHE" }, usuarioId);
    const depois = (await resumoDoAno("2031-03-01"))!.resumo;
    expect(depois.planejados).toBe(11);
    expect(depois.faltamParaMeta).toBe(0);

    await definirReposicao({ data: SAB, ativo: false }, usuarioId);
    expect((await resumoDoAno("2031-03-01"))!.resumo.planejados).toBe(10);

    // Feriado nao previsto numa quarta reduz em 1.
    await registrarFeriadoNaoPrevisto({ data: QUA, motivo: "OUTRO" }, usuarioId);
    expect((await resumoDoAno("2031-03-01"))!.resumo.planejados).toBe(9);
  });
});

describe("ano letivo e configuracoes", () => {
  it("um ano letivo ativo por vez e validacao de datas", async () => {
    expect((await salvarAnoLetivo({ inicio: "2031-02-03", fim: "2031-12-12" }, usuarioId)).ok).toBe(
      true,
    );
    expect(await db.anoLetivo.count({ where: { ativo: true } })).toBe(1);
    expect(await salvarAnoLetivo({ inicio: "2031-12-12", fim: "2031-02-03" }, usuarioId)).toEqual({
      ok: false,
      erro: "O fim precisa ser depois do início.",
    });
  });

  it("salva configuracoes gerais com turmas sem repeticao", async () => {
    const r = await salvarConfiguracoes(
      {
        nomeEscola: "Escola Teste",
        alunosAtendidosPorDia: 250,
        diasAvisoValidade: 20,
        diasAvisoCritico: 5,
        antecedenciaPedidoDias: 25,
        janelaMediaDiasLetivos: 30,
        coberturaSugestaoDiasLetivos: 50,
        turmas: ["1º A", "1º A", "2º B"],
      },
      usuarioId,
    );
    expect(r.ok).toBe(true);
    const c = await carregarConfiguracao();
    expect(c).toMatchObject({
      nomeEscola: "Escola Teste",
      alunosAtendidosPorDia: 250,
      turmas: ["1º A", "2º B"],
    });
    const invalida = await salvarConfiguracoes(
      { ...c, diasAvisoValidade: 5, diasAvisoCritico: 7 },
      usuarioId,
    );
    expect(invalida.ok).toBe(false);
    await db.configuracao.deleteMany();
  });
});

describe("itens novos", () => {
  it("cadastra bebida incompativel e lanche; nome repetido e recusado", async () => {
    await db.item.deleteMany({ where: { nome: { in: ["Iogurte de teste", "Esfiha de teste"] } } });
    const bebida = await criarItem(
      {
        nome: "Iogurte de teste",
        categoria: "BEBIDA",
        unidade: "UNIDADE",
        custoReferenciaCentavos: 230,
        compativelComLanche: false,
      },
      usuarioId,
    );
    expect(bebida).toEqual({ ok: true, mensagem: "Iogurte de teste cadastrado." });
    const lanche = await criarItem(
      {
        nome: "Esfiha de teste",
        categoria: "LANCHE",
        custoReferenciaCentavos: 0,
        compativelComLanche: false,
      },
      usuarioId,
    );
    expect(lanche.ok).toBe(true);
    // Para lanche a compatibilidade nao se aplica: fica true.
    const salvo = await db.item.findUnique({ where: { nome: "Esfiha de teste" } });
    expect(salvo).toMatchObject({ compativelComLanche: true, unidade: "UNIDADE" });
    expect(
      (
        await criarItem(
          { nome: "Esfiha de teste", categoria: "LANCHE", custoReferenciaCentavos: 1 },
          usuarioId,
        )
      ).ok,
    ).toBe(false);
    // Editar custo e unidade; compatibilidade ignorada em lanche.
    await atualizarItem(
      { id: salvo!.id, custoReferenciaCentavos: 310, unidade: "CAIXA", compativelComLanche: false },
      usuarioId,
    );
    expect(await db.item.findUnique({ where: { id: salvo!.id } })).toMatchObject({
      custoReferenciaCentavos: 310,
      unidade: "CAIXA",
      compativelComLanche: true,
    });
    await db.item.deleteMany({ where: { nome: { in: ["Iogurte de teste", "Esfiha de teste"] } } });
  });
});
