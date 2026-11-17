import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ERRO_PRONTUARIO } from "@/domain/prontuario";
import { hashSenha } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  cifrarProntuario,
  decifrarProntuario,
  hashProntuario,
  segredosDoAmbiente,
} from "@/lib/prontuario-cripto";
import {
  ERRO_FORA_DA_LISTA,
  ERRO_JA_AVALIOU,
  LIMITE_RAJADA,
  conferirToken,
  enviarAvaliacao,
  gerarToken,
  hashIp,
} from "@/server/avaliacao-service";
import {
  alterarStatusOcorrencia,
  listarOcorrencias,
  ocultarAvaliacao,
  registrarOcorrencia,
} from "@/server/ocorrencias-service";
import { apagarProntuariosAntigos } from "@/server/prontuarios-service";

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
  await db.prontuarioAutorizado.deleteMany();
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

const tokenAntigo = (agora: Date) => gerarToken(agora.getTime() - 10_000);
const enviar = (extra: Record<string, unknown> = {}, ip = "10.0.0.1", agora: Date = AGORA) =>
  enviarAvaliacao(
    {
      token: tokenAntigo(agora),
      entregaId,
      prontuario: "CJ3012345",
      nota: 4,
      aspectos: ["Sabor"],
      comentario: "<b>bom</b>",
      ...extra,
    },
    { ip, agora },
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
  });
});

describe("envio da avaliacao com prontuario", () => {
  it("grava como ocorrencia de aluno, com hash do IP e do prontuario e a cifra", async () => {
    expect(await enviar({ prontuario: " cj 301-2345 " })).toEqual({ ok: true, entregaId });
    const o = await db.ocorrencia.findFirstOrThrow({ where: { entregaId, origem: "ALUNO" } });
    expect(o).toMatchObject({
      nota: 4,
      aspectos: JSON.stringify(["Sabor"]),
      texto: "<b>bom</b>",
      criadoPorId: null,
      dataEnvio: HOJE,
    });
    expect(o.ipHash).toBe(hashIp("10.0.0.1", HOJE));
    expect(o.prontuarioHash).toMatch(/^[0-9a-f]{64}$/);
    expect(decifrarProntuario(o.prontuarioCifrado!, segredosDoAmbiente())).toBe("CJ3012345");
  });

  it("o mesmo prontuario duas vezes no mesmo dia e bloqueado; no dia seguinte e aceito", async () => {
    expect((await enviar()).ok).toBe(true);
    expect(await enviar({}, "10.9.9.9")).toEqual({ ok: false, erro: ERRO_JA_AVALIOU });
    // 23h50 em Sao Paulo ainda e o mesmo dia civil (02h50 UTC do dia seguinte).
    const mesmoDia = new Date("2027-07-08T02:50:00Z");
    expect(await enviar({}, "10.0.0.1", mesmoDia)).toEqual({ ok: false, erro: ERRO_JA_AVALIOU });
    const amanha = new Date("2027-07-08T15:00:00Z");
    expect((await enviar({}, "10.0.0.1", amanha)).ok).toBe(true);
  });

  it("o indice unico do banco barra o segundo envio mesmo sem a checagem", async () => {
    await enviar();
    const o = await db.ocorrencia.findFirstOrThrow({ where: { entregaId, origem: "ALUNO" } });
    await expect(
      db.ocorrencia.create({
        data: {
          origem: "ALUNO",
          data: HOJE,
          nota: 1,
          prontuarioHash: o.prontuarioHash,
          dataEnvio: HOJE,
        },
      }),
    ).rejects.toThrow();
  });

  it("dois prontuarios diferentes no mesmo IP sao aceitos (Wi-Fi da escola)", async () => {
    for (const prontuario of ["CJ3012345", "CJ3054321", "CJ3099999", "CJ3088888"]) {
      expect((await enviar({ prontuario })).ok).toBe(true);
    }
  });

  it("formato invalido e recusado", async () => {
    for (const prontuario of ["", "CJ301234", "123456789", "CJ30123456"]) {
      expect(await enviar({ prontuario })).toEqual({ ok: false, erro: ERRO_PRONTUARIO });
    }
    expect(await db.ocorrencia.count({ where: { entregaId } })).toBe(0);
  });

  it("com lista importada, prontuario fora dela e recusado", async () => {
    const s = segredosDoAmbiente();
    await db.prontuarioAutorizado.create({ data: { hash: hashProntuario("CJ3054321", s) } });
    expect(await enviar({ prontuario: "CJ3012345" })).toEqual({
      ok: false,
      erro: ERRO_FORA_DA_LISTA,
    });
    expect((await enviar({ prontuario: "CJ3054321" })).ok).toBe(true);
  });

  it("limite contra rajadas: 30 envios por minuto por IP", async () => {
    const ipHash = hashIp("10.0.0.7", HOJE);
    await db.ocorrencia.createMany({
      data: Array.from({ length: LIMITE_RAJADA }, () => ({
        origem: "ALUNO" as const,
        data: HOJE,
        nota: 3,
        ipHash,
        criadoEm: new Date(AGORA.getTime() - 20_000),
      })),
    });
    expect(await enviar({}, "10.0.0.7")).toEqual({
      ok: false,
      erro: "Muitos envios seguidos. Tente de novo em um minuto.",
    });
    expect((await enviar({}, "10.0.0.7", new Date(AGORA.getTime() + 60_000))).ok).toBe(true);
  });

  it("honeypot, rapido demais, entrega errada e nota invalida", async () => {
    expect(await enviar({ site: "http://spam" })).toEqual({
      ok: false,
      erro: "",
      silencioso: true,
    });
    expect((await enviar({ token: gerarToken(AGORA.getTime() - 1000) })).ok).toBe(false);
    expect((await enviar({ entregaId: "outra" })).ok).toBe(false);
    expect((await enviar({ nota: 0 })).ok).toBe(false);
    expect(await db.ocorrencia.count({ where: { entregaId } })).toBe(0);
  });

  it("apaga hashes com mais de 30 dias e a cifra com mais de 1 ano", async () => {
    const antiga = await db.ocorrencia.create({
      data: {
        origem: "ALUNO",
        data: "2027-07-01",
        nota: 3,
        ipHash: "x",
        prontuarioHash: "y",
        prontuarioCifrado: cifrarProntuario("CJ3000001", segredosDoAmbiente()),
        dataEnvio: "2026-06-01",
        criadoEm: new Date("2026-06-01T12:00:00Z"),
      },
    });
    await enviar();
    const depois = await db.ocorrencia.findUnique({ where: { id: antiga.id } });
    expect(depois).toMatchObject({ ipHash: null, prontuarioHash: null });
    expect(depois?.prontuarioCifrado).not.toBeNull();
    expect(await apagarProntuariosAntigos(AGORA)).toBeGreaterThanOrEqual(1);
    const apagada = await db.ocorrencia.findUnique({ where: { id: antiga.id } });
    expect(apagada?.prontuarioCifrado).toBeNull();
  });

  it("admin ve o prontuario completo; operador ve mascarado; anonima antiga fica nula", async () => {
    await enviar();
    await db.ocorrencia.create({ data: { origem: "ALUNO", data: HOJE, nota: 2, entregaId } });
    const filtro = { origem: "ALUNO" as const, de: HOJE, ate: HOJE };
    const admin = await listarOcorrencias(filtro, true, "ADMIN");
    const operador = await listarOcorrencias(filtro, true, "OPERADOR");
    expect(admin.map((o) => o.prontuario)).toContain("CJ3012345");
    expect(admin.map((o) => o.prontuario)).toContain(null);
    expect(operador.map((o) => o.prontuario)).toContain("CJ30•••45");
    expect(operador.map((o) => o.prontuario)).not.toContain("CJ3012345");
  });

  it("o banco nao contem nenhum prontuario em texto puro", async () => {
    await enviar({ prontuario: "CJ3012345" });
    await enviar({ prontuario: "cj3077777" });
    const linhas = [
      ...(await db.ocorrencia.findMany()),
      ...(await db.auditoria.findMany()),
      ...(await db.prontuarioAutorizado.findMany()),
    ];
    const tudo = JSON.stringify(linhas).toUpperCase();
    expect(tudo).not.toContain("CJ3012345");
    expect(tudo).not.toContain("CJ3077777");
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
