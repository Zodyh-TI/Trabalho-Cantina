import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashSenha } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  conferirToken,
  enviarAvaliacao,
  gerarToken,
  hashIp,
  segundosAteFimDoDia,
} from "@/server/avaliacao-service";
import {
  alterarStatusOcorrencia,
  listarOcorrencias,
  ocultarAvaliacao,
  registrarOcorrencia,
} from "@/server/ocorrencias-service";

// Quarta-feira, 07/07/2027, 12h em Sao Paulo (15h UTC).
const AGORA = new Date("2027-07-07T15:00:00Z");
const HOJE = "2027-07-07";
let usuarioId: string;
let entregaId: string;

beforeAll(async () => {
  const u = await db.usuario.upsert({
    where: { email: "avaliacao@ifsp.edu.br" },
    update: {},
    create: {
      email: "avaliacao@ifsp.edu.br",
      nome: "Avaliacao",
      senhaHash: await hashSenha("senha-inicial-1"),
      papel: "ADMIN",
    },
  });
  usuarioId = u.id;
});

beforeEach(async () => {
  await db.ocorrencia.deleteMany({ where: { data: { gte: "2027-07-01", lte: "2027-07-31" } } });
  await db.entrega.deleteMany({ where: { data: { gte: "2027-07-01", lte: "2027-07-31" } } });
  const lanche = await db.item.upsert({
    where: { nome: "Lanche avaliacao teste" },
    update: {},
    create: { nome: "Lanche avaliacao teste", categoria: "LANCHE" },
  });
  const bebida = await db.item.upsert({
    where: { nome: "Bebida avaliacao teste" },
    update: {},
    create: { nome: "Bebida avaliacao teste", categoria: "BEBIDA" },
  });
  entregaId = (
    await db.entrega.create({
      data: { data: HOJE, itemPrincipalId: lanche.id, bebidaId: bebida.id, criadoPorId: usuarioId },
    })
  ).id;
});

const tokenAntigo = () => gerarToken(AGORA.getTime() - 10_000);
const enviar = (extra: Record<string, unknown> = {}, ip = "10.0.0.1", cookie?: string) =>
  enviarAvaliacao(
    {
      token: tokenAntigo(),
      entregaId,
      nota: 4,
      aspectos: ["Sabor"],
      comentario: "<b>bom</b>",
      ...extra,
    },
    { ip, cookieEnviada: cookie, agora: AGORA },
  );

describe("token do formulario", () => {
  it("assinado, com tempo minimo de 3s e validade", () => {
    const t = gerarToken(1_000_000);
    expect(conferirToken(t, 1_005_000)).toBe("ok");
    expect(conferirToken(t, 1_001_000)).toBe("rapido");
    expect(conferirToken(t, 1_000_000 + 3 * 60 * 60 * 1000)).toBe("invalido");
    expect(conferirToken(`${1_000_000}.adulterado`, 1_005_000)).toBe("invalido");
    expect(conferirToken("lixo", 1_005_000)).toBe("invalido");
  });

  it("hash do IP muda a cada dia e nao contem o IP", () => {
    expect(hashIp("10.0.0.1", "2027-07-07")).not.toBe(hashIp("10.0.0.1", "2027-07-08"));
    expect(hashIp("10.0.0.1", "2027-07-07")).not.toContain("10.0.0.1");
    expect(segundosAteFimDoDia(AGORA)).toBeGreaterThan(60);
  });
});

describe("envio da avaliacao", () => {
  it("grava anonima como ocorrencia de aluno, com hash e sem IP", async () => {
    expect(await enviar()).toEqual({ ok: true, entregaId });
    const o = await db.ocorrencia.findFirstOrThrow({ where: { entregaId, origem: "ALUNO" } });
    expect(o).toMatchObject({
      nota: 4,
      aspectos: '["Sabor"]',
      texto: "<b>bom</b>",
      criadoPorId: null,
    });
    expect(o.ipHash).toBe(hashIp("10.0.0.1", HOJE));
  });

  it("limite de 3 por dia por hash de IP", async () => {
    for (let i = 0; i < 3; i++) expect((await enviar()).ok).toBe(true);
    expect(await enviar()).toEqual({
      ok: false,
      erro: "Limite de avaliações de hoje atingido neste aparelho.",
    });
    expect((await enviar({}, "10.0.0.2")).ok).toBe(true);
  });

  it("honeypot, rapido demais, cookie da mesma entrega e entrega errada", async () => {
    expect(await enviar({ site: "http://spam" })).toEqual({
      ok: false,
      erro: "",
      silencioso: true,
    });
    expect((await enviar({ token: gerarToken(AGORA.getTime() - 1000) })).ok).toBe(false);
    expect(await enviar({}, "10.0.0.3", entregaId)).toEqual({
      ok: false,
      erro: "Você já avaliou este lanche.",
    });
    expect((await enviar({ entregaId: "outra" })).ok).toBe(false);
    expect((await enviar({ nota: 0 })).ok).toBe(false);
    expect(await db.ocorrencia.count({ where: { entregaId } })).toBe(0);
  });

  it("apaga hashes com mais de 30 dias", async () => {
    const antiga = await db.ocorrencia.create({
      data: {
        origem: "ALUNO",
        data: "2027-07-01",
        nota: 3,
        ipHash: "x",
        criadoEm: new Date("2027-06-01T12:00:00Z"),
      },
    });
    await enviar();
    expect((await db.ocorrencia.findUnique({ where: { id: antiga.id } }))?.ipHash).toBeNull();
  });
});

describe("ocorrencias da equipe", () => {
  it("registra, resolve com o que foi feito e oculta avaliacao com motivo", async () => {
    const f = new FormData();
    f.set("data", HOJE);
    f.set("tipo", "QUALIDADE");
    f.set("gravidade", "ALTA");
    f.set("texto", "12 pães chegaram com mofo.");
    f.set("quantidadeAfetada", "12");
    const r = await registrarOcorrencia(f, usuarioId);
    expect(r.ok).toBe(true);
    const id = r.ok ? r.id! : "";
    expect((await db.ocorrencia.findUnique({ where: { id } }))?.entregaId).toBe(entregaId);
    expect((await alterarStatusOcorrencia({ id, status: "RESOLVIDA" }, usuarioId)).ok).toBe(false);
    expect(
      (
        await alterarStatusOcorrencia(
          { id, status: "RESOLVIDA", solucao: "Devolvidos." },
          usuarioId,
        )
      ).ok,
    ).toBe(true);

    await enviar();
    const aluno = await db.ocorrencia.findFirstOrThrow({ where: { origem: "ALUNO", entregaId } });
    expect((await ocultarAvaliacao({ id: aluno.id, oculta: true }, usuarioId)).ok).toBe(false);
    expect(
      (await ocultarAvaliacao({ id: aluno.id, oculta: true, motivo: "Spam" }, usuarioId)).ok,
    ).toBe(true);
    const visiveis = await listarOcorrencias({ origem: "TODAS", de: HOJE, ate: HOJE }, false);
    expect(visiveis.map((o) => o.origem)).toEqual(["EQUIPE"]);
  });

  it("recusa foto que nao e imagem pelo conteudo e mais de 3 fotos", async () => {
    const f = new FormData();
    f.set("data", HOJE);
    f.set("tipo", "OUTRO");
    f.set("gravidade", "BAIXA");
    f.set("texto", "Teste de foto.");
    f.append("fotos", new File(["<svg onload=alert(1)>"], "x.png", { type: "image/png" }));
    expect(await registrarOcorrencia(f, usuarioId)).toEqual({
      ok: false,
      erro: "Envie fotos JPEG, PNG ou WebP.",
    });
    const g = new FormData();
    for (const [k, v] of f.entries()) if (k !== "fotos") g.set(k, v as string);
    for (let i = 0; i < 4; i++)
      g.append("fotos", new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], `${i}.jpg`));
    expect(await registrarOcorrencia(g, usuarioId)).toEqual({
      ok: false,
      erro: "Envie no máximo 3 fotos.",
    });
  });
});
