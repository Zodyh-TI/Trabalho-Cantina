import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CATALOGO_INICIAL } from "@/domain/catalogo";
import { hashSenha } from "@/lib/auth";
import { db } from "@/lib/db";
import { criarSessao } from "@/lib/session";
import { alterarStatus, salvarSemana } from "@/server/cardapio-service";
import { atualizarItem, definirDia, salvarRegras, trocarSenha } from "@/server/cadastros-service";

// Semana 2 de 2030: segunda 07/01 a sexta 11/01. Longe de qualquer dado de outro teste.
const SEG = "2030-01-07";
const TER = "2030-01-08";
const QUA = "2030-01-09";
const QUI = "2030-01-10";
const SEX = "2030-01-11";

let usuarioId: string;
const id: Record<string, string> = {};

beforeAll(async () => {
  const usuario = await db.usuario.upsert({
    where: { email: "servicos@ifsp.edu.br" },
    update: {},
    create: {
      email: "servicos@ifsp.edu.br",
      nome: "Servicos",
      senhaHash: await hashSenha("senha-inicial-1"),
      papel: "ADMIN",
    },
  });
  usuarioId = usuario.id;
  for (const item of CATALOGO_INICIAL) {
    const salvo = await db.item.upsert({ where: { nome: item.nome }, update: item, create: item });
    id[item.nome] = salvo.id;
  }
});

beforeEach(async () => {
  await db.entrega.deleteMany({ where: { data: { gte: "2030-01-01", lte: "2030-12-31" } } });
  await db.diaLetivo.deleteMany({ where: { data: { gte: "2030-01-01", lte: "2030-12-31" } } });
  await db.item.updateMany({ data: { ativo: true } });
  await db.configuracao.deleteMany();
});

const dia = (data: string, principal: string, bebida: string) => ({
  data,
  itemPrincipalId: id[principal],
  bebidaId: id[bebida],
});

const semanaValida = () => [
  dia(SEG, "Pão com carne", "Suco de laranja"),
  dia(TER, "Polvilho", "Vitamina"),
  dia(QUA, "Empadinha", "Suco de uva de soja"),
  dia(QUI, "Maizena", "Achocolatado"),
  dia(SEX, "Pão com queijo e presunto", "Água de coco"),
];

const contarSemana = () => db.entrega.count({ where: { data: { gte: SEG, lte: SEX } } });

describe("salvarSemana (chamada direta, sem interface)", () => {
  it("grava uma semana valida e registra auditoria", async () => {
    expect(await salvarSemana({ segunda: SEG, dias: semanaValida() }, usuarioId)).toEqual({
      ok: true,
      salvas: 5,
    });
    expect(await contarSemana()).toBe(5);
    const auditoria = await db.auditoria.findFirst({
      where: { acao: "cardapio_salvo", alvo: SEG },
    });
    expect(auditoria?.usuarioId).toBe(usuarioId);
  });

  it("recusa vitamina na segunda e nao grava nada", async () => {
    const dias = semanaValida();
    dias[0] = dia(SEG, "Pão com carne", "Vitamina");
    const r = await salvarSemana({ segunda: SEG, dias }, usuarioId);
    expect(r).toMatchObject({ ok: false, erro: "Vitamina não pode acompanhar lanche." });
    expect(await contarSemana()).toBe(0);
  });

  it("recusa achocolatado na sexta, lanche repetido e biscoito na quarta", async () => {
    const casos = [
      [4, dia(SEX, "Pão com queijo e presunto", "Achocolatado"), "R5"],
      [2, dia(QUA, "Pão com carne", "Suco de uva"), "R4"],
      [2, dia(QUA, "Cream Cracker", "Suco de uva"), "R2"],
      [1, dia(TER, "Pão com frango", "Suco de uva"), "R3"],
    ] as const;
    for (const [indice, substituto, codigo] of casos) {
      const dias = semanaValida();
      dias[indice] = substituto;
      const r = await salvarSemana({ segunda: SEG, dias }, usuarioId);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.violacoes?.map((v) => v.codigo)).toContain(codigo);
    }
    expect(await contarSemana()).toBe(0);
  });

  it("recusa semana incompleta, data repetida e entrega em dia nao letivo", async () => {
    expect(
      (await salvarSemana({ segunda: SEG, dias: semanaValida().slice(0, 4) }, usuarioId)).ok,
    ).toBe(false);
    expect(
      (
        await salvarSemana(
          { segunda: SEG, dias: [...semanaValida(), semanaValida()[0]] },
          usuarioId,
        )
      ).ok,
    ).toBe(false);
    await db.diaLetivo.create({ data: { data: QUA, letivo: false, observacao: "Feriado" } });
    const r = await salvarSemana({ segunda: SEG, dias: semanaValida() }, usuarioId);
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.violacoes?.[0]).toMatchObject({ codigo: "R1", data: QUA });

    // Sem a quarta, a semana com feriado e aceita.
    const semFeriado = semanaValida().filter((d) => d.data !== QUA);
    expect((await salvarSemana({ segunda: SEG, dias: semFeriado }, usuarioId)).ok).toBe(true);
  });

  it("recusa item inativo, item inexistente, outra semana e entrada malformada", async () => {
    await db.item.update({ where: { id: id["Empadinha"] }, data: { ativo: false } });
    expect(await salvarSemana({ segunda: SEG, dias: semanaValida() }, usuarioId)).toMatchObject({
      ok: false,
      erro: "Empadinha está inativo.",
    });
    const inexistente = semanaValida();
    inexistente[0] = { ...inexistente[0], bebidaId: "nao-existe" };
    expect((await salvarSemana({ segunda: SEG, dias: inexistente }, usuarioId)).ok).toBe(false);
    const foraDaSemana = [{ ...semanaValida()[0], data: "2030-01-14" }];
    expect((await salvarSemana({ segunda: SEG, dias: foraDaSemana }, usuarioId)).ok).toBe(false);
    expect((await salvarSemana({ segunda: "ontem", dias: [] }, usuarioId)).ok).toBe(false);
    expect((await salvarSemana({ segunda: SEG, dias: [] }, usuarioId)).ok).toBe(false);
  });

  it("respeita a regra opcional de nao repetir bebida", async () => {
    await salvarRegras(
      { permitirRepetirBiscoito: true, permitirRepetirBebida: false },
      { id: usuarioId, papel: "ADMIN" },
    );
    const dias = semanaValida();
    dias[2] = dia(QUA, "Empadinha", "Suco de laranja");
    const r = await salvarSemana({ segunda: SEG, dias }, usuarioId);
    expect(r.ok).toBe(false);
  });

  it("salvar de novo remove entregas de dias que deixaram de ser letivos", async () => {
    await salvarSemana({ segunda: SEG, dias: semanaValida() }, usuarioId);
    await db.diaLetivo.create({ data: { data: QUI, letivo: false } });
    const semQuinta = semanaValida().filter((d) => d.data !== QUI);
    expect((await salvarSemana({ segunda: SEG, dias: semQuinta }, usuarioId)).ok).toBe(true);
    expect(await db.entrega.findUnique({ where: { data: QUI } })).toBeNull();
  });
});

describe("alterarStatus", () => {
  it("marca entregue ate hoje, recusa dia futuro e dia sem entrega", async () => {
    await salvarSemana({ segunda: SEG, dias: semanaValida() }, usuarioId);
    expect(await alterarStatus({ data: SEG, status: "ENTREGUE" }, usuarioId, SEG)).toEqual({
      ok: true,
    });
    expect((await db.entrega.findUnique({ where: { data: SEG } }))?.status).toBe("ENTREGUE");
    expect(await alterarStatus({ data: SEX, status: "ENTREGUE" }, usuarioId, SEG)).toMatchObject({
      ok: false,
      erro: "A entrega de sexta (11/01) ainda não aconteceu.",
    });
    expect((await alterarStatus({ data: SEX, status: "CANCELADA" }, usuarioId, SEG)).ok).toBe(true);
    expect((await alterarStatus({ data: "2030-01-12", status: "ENTREGUE" }, usuarioId)).ok).toBe(
      false,
    );
    expect((await alterarStatus({ data: SEG, status: "PERDIDA" }, usuarioId)).ok).toBe(false);
  });
});

describe("definirDia", () => {
  it("dia nao letivo remove entrega planejada e bloqueia se ja foi entregue", async () => {
    await salvarSemana({ segunda: SEG, dias: semanaValida() }, usuarioId);
    const r = await definirDia({ data: QUA, letivo: false, observacao: "Feriado" }, usuarioId);
    expect(r).toEqual({ ok: true, mensagem: "A entrega de 09/01 foi removida." });
    expect(await db.entrega.findUnique({ where: { data: QUA } })).toBeNull();

    await alterarStatus({ data: SEG, status: "ENTREGUE" }, usuarioId, SEG);
    expect((await definirDia({ data: SEG, letivo: false }, usuarioId)).ok).toBe(false);

    expect((await definirDia({ data: QUA, letivo: true }, usuarioId)).ok).toBe(true);
    expect(await db.diaLetivo.findUnique({ where: { data: QUA } })).toBeNull();
    expect((await definirDia({ data: "2030-01-12", letivo: false }, usuarioId)).ok).toBe(false);
  });
});

describe("itens e configuracoes", () => {
  it("renomeia e desativa item, recusando nome repetido", async () => {
    expect((await atualizarItem({ id: id["Polvilho"], nome: "Maizena" }, usuarioId)).ok).toBe(
      false,
    );
    expect((await atualizarItem({ id: id["Polvilho"], ativo: false }, usuarioId)).ok).toBe(true);
    expect((await db.item.findUnique({ where: { id: id["Polvilho"] } }))?.ativo).toBe(false);
    expect((await atualizarItem({ id: id["Polvilho"], nome: "x" }, usuarioId)).ok).toBe(false);
  });

  it("apenas administrador altera regras", async () => {
    const r = await salvarRegras(
      { permitirRepetirBiscoito: false, permitirRepetirBebida: true },
      { id: usuarioId, papel: "OPERADOR" },
    );
    expect(r.ok).toBe(false);
  });

  it("troca de senha confere a atual, aplica a politica e encerra outras sessoes", async () => {
    const atual = await criarSessao(usuarioId);
    await criarSessao(usuarioId);
    const sessaoAtual = await db.sessao.findFirstOrThrow({
      where: { usuarioId },
      orderBy: { criadoEm: "asc" },
    });
    expect(atual.token).toBeTruthy();

    const base = { atual: "senha-inicial-1", confirmacao: "", nova: "" };
    expect(
      await trocarSenha(
        { ...base, atual: "errada", nova: "x", confirmacao: "x" },
        usuarioId,
        sessaoAtual.id,
      ),
    ).toMatchObject({ ok: false, erro: "Senha atual incorreta." });
    expect(
      await trocarSenha(
        { ...base, nova: "12345678", confirmacao: "12345678" },
        usuarioId,
        sessaoAtual.id,
      ),
    ).toMatchObject({ ok: false, erro: "Essa senha é muito comum. Escolha outra." });
    expect(
      await trocarSenha(
        { ...base, nova: "cantina-bloco-b", confirmacao: "outra" },
        usuarioId,
        sessaoAtual.id,
      ),
    ).toMatchObject({ ok: false, erro: "A confirmação não confere." });
    expect(
      await trocarSenha(
        { ...base, nova: "cantina-bloco-b", confirmacao: "cantina-bloco-b" },
        usuarioId,
        sessaoAtual.id,
      ),
    ).toMatchObject({ ok: true });
    expect(await db.sessao.count({ where: { usuarioId } })).toBe(1);
  });
});
