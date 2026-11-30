import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashSenha } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  JANELA_MS,
  MAX_FALHAS,
  MAX_FALHAS_CONTA,
  MAX_FALHAS_IP,
  estaBloqueado,
} from "@/lib/rate-limit";
import {
  DURACAO_SESSAO_S,
  criarSessao,
  destruirSessao,
  nomeCookieSessao,
  opcoesCookieSessao,
  validarSessao,
} from "@/lib/session";
import { ipDaRequisicao, origemPermitida } from "@/lib/origem";
import { tentarLogin } from "@/server/auth-service";
import { proxy } from "@/proxy";

const EMAIL = "luiscae@ifsp.edu.br";
const SENHA = "senha-do-teste-unitario";
let usuarioId: string;

beforeAll(async () => {
  const usuario = await db.usuario.upsert({
    where: { email: EMAIL },
    update: {},
    create: { email: EMAIL, nome: "Luis", senhaHash: await hashSenha(SENHA), papel: "ADMIN" },
  });
  usuarioId = usuario.id;
});

beforeEach(async () => {
  await db.tentativaLogin.deleteMany();
  await db.sessao.deleteMany();
});

const login = (senha: string, email = EMAIL, ip = "10.0.0.1") =>
  tentarLogin({ email, senha, ip, userAgent: "vitest" });

describe("login", () => {
  it("aceita a senha certa, ignora caixa do e-mail e cria sessao", async () => {
    const r = await login(SENHA, "  LuisCAE@ifsp.edu.br ");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.usuario.nome).toBe("Luis");
    expect(r.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await db.auditoria.count({ where: { acao: "login", usuarioId } })).toBeGreaterThan(0);
  });

  it("recusa senha errada sem dizer qual campo falhou", async () => {
    expect(await login("errada")).toEqual({ ok: false, motivo: "credenciais" });
    expect(await login(SENHA, "ninguem@ifsp.edu.br")).toEqual({
      ok: false,
      motivo: "credenciais",
    });
  });

  it("e-mail inexistente leva o mesmo tempo que senha errada", async () => {
    const medir = async (fn: () => Promise<unknown>) => {
      const inicio = performance.now();
      await fn();
      return performance.now() - inicio;
    };
    await login("aquecimento-1", "x@y.z", "10.9.9.9");
    await login("aquecimento-2", EMAIL, "10.9.9.8");

    const existente: number[] = [];
    const inexistente: number[] = [];
    for (let i = 0; i < 4; i++) {
      existente.push(await medir(() => login("errada", EMAIL, `10.1.0.${i}`)));
      inexistente.push(await medir(() => login("errada", `nao${i}@ifsp.edu.br`, `10.2.0.${i}`)));
    }
    const media = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const razao = media(inexistente) / media(existente);
    expect(razao).toBeGreaterThan(0.6);
    expect(razao).toBeLessThan(1.6);
  });

  it("bloqueia apos 5 falhas por e-mail + IP em 15 minutos", async () => {
    for (let i = 0; i < MAX_FALHAS - 1; i++) {
      expect(await login("errada")).toMatchObject({ ok: false, motivo: "credenciais" });
    }
    // A quinta falha ja devolve o bloqueio, com o horario de liberacao.
    const quinta = await login("errada");
    expect(quinta).toMatchObject({ ok: false, motivo: "bloqueado" });
    const liberaEm = quinta.ok === false && quinta.motivo === "bloqueado" ? quinta.liberaEm : null;
    expect(liberaEm!.getTime() - Date.now()).toBeGreaterThan(JANELA_MS - 60_000);
    expect(liberaEm!.getTime() - Date.now()).toBeLessThanOrEqual(JANELA_MS);
    // Mesmo com a senha certa, a combinacao fica bloqueada.
    expect(await login(SENHA)).toMatchObject({ ok: false, motivo: "bloqueado" });
    // Outro IP nao e afetado.
    expect((await login(SENHA, EMAIL, "10.0.0.2")).ok).toBe(true);
  });

  it("bloqueia o IP apos 20 falhas somando e-mails diferentes", async () => {
    for (let i = 0; i < MAX_FALHAS_IP; i++) {
      await login("errada", `varredura-${i}@ifsp.edu.br`, "10.9.0.1");
    }
    expect(await login(SENHA, EMAIL, "10.9.0.1")).toMatchObject({ ok: false, motivo: "bloqueado" });
    expect((await login(SENHA, EMAIL, "10.9.0.2")).ok).toBe(true);
  });

  it("bloqueia a conta apos 10 falhas vindas de IPs diferentes (IP forjado ou distribuido)", async () => {
    for (let i = 0; i < MAX_FALHAS_CONTA - 1; i++) {
      expect(await login("errada", EMAIL, `172.16.0.${i}`)).toMatchObject({
        motivo: "credenciais",
      });
    }
    // A decima falha, de mais um IP novo, ja bloqueia a conta em qualquer IP.
    expect(await login("errada", EMAIL, "172.16.1.1")).toMatchObject({ motivo: "bloqueado" });
    expect(await login(SENHA, EMAIL, "172.16.9.9")).toMatchObject({ motivo: "bloqueado" });
    // Outras contas seguem livres.
    expect(await estaBloqueado("outra@ifsp.edu.br", "172.16.9.9")).toBe(false);
  });

  it("falhas antigas saem da janela e sucesso zera a contagem", async () => {
    const antiga = new Date(Date.now() - 16 * 60 * 1000);
    for (let i = 0; i < MAX_FALHAS; i++) {
      await db.tentativaLogin.create({
        data: { email: EMAIL, ip: "10.0.0.3", sucesso: false, criadoEm: antiga },
      });
    }
    expect(await estaBloqueado(EMAIL, "10.0.0.3")).toBe(false);

    for (let i = 0; i < MAX_FALHAS - 1; i++) await login("errada", EMAIL, "10.0.0.4");
    expect((await login(SENHA, EMAIL, "10.0.0.4")).ok).toBe(true);
    await login("errada", EMAIL, "10.0.0.4");
    expect(await estaBloqueado(EMAIL, "10.0.0.4")).toBe(false);
  });
});

describe("sessao", () => {
  it("guarda apenas o SHA-256 do token", async () => {
    const { token } = await criarSessao(usuarioId);
    const registros = await db.sessao.findMany();
    expect(registros).toHaveLength(1);
    expect(registros[0].tokenHash).not.toBe(token);
    expect(registros[0].tokenHash).toBe(createHash("sha256").update(token).digest("hex"));
  });

  it("valida, expira e destroi", async () => {
    const { token } = await criarSessao(usuarioId);
    const valida = await validarSessao(token);
    expect(valida?.usuario.email).toBe(EMAIL);
    expect(valida?.renovada).toBe(false);
    expect(await validarSessao("token-inexistente")).toBeNull();
    expect(await validarSessao(undefined)).toBeNull();
    expect(await validarSessao("x".repeat(200))).toBeNull();

    await destruirSessao(token);
    expect(await validarSessao(token)).toBeNull();
    await destruirSessao(undefined);

    const expirada = await criarSessao(usuarioId);
    await db.sessao.updateMany({ data: { expiraEm: new Date(Date.now() - 1000) } });
    expect(await validarSessao(expirada.token)).toBeNull();
    expect(await db.sessao.count()).toBe(0);
  });

  it("renova quando falta menos de 1 hora", async () => {
    const { token } = await criarSessao(usuarioId);
    await db.sessao.updateMany({ data: { expiraEm: new Date(Date.now() + 30 * 60 * 1000) } });
    const renovada = await validarSessao(token);
    expect(renovada?.renovada).toBe(true);
    expect(renovada!.expiraEm.getTime()).toBeGreaterThan(Date.now() + 7 * 60 * 60 * 1000);
  });

  it("cookie HttpOnly, Secure e SameSite=Lax com prefixo __Host- em producao", () => {
    expect(nomeCookieSessao(true)).toBe("__Host-sessao");
    expect(opcoesCookieSessao(true)).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 28800,
    });
    expect(DURACAO_SESSAO_S).toBe(28800);
    // Em localhost sem HTTPS: sem prefixo e sem Secure.
    expect(nomeCookieSessao(false)).toBe("sessao");
    expect(opcoesCookieSessao(false).secure).toBe(false);
  });
});

describe("proxy", () => {
  const requisicao = (caminho: string, token?: string) =>
    new NextRequest(new URL(caminho, "http://localhost:3000"), {
      headers: token ? { cookie: `${nomeCookieSessao()}=${token}` } : {},
    });

  it("redireciona rota protegida para /login sem sessao", async () => {
    for (const caminho of ["/painel", "/cardapio", "/", "/configuracoes"]) {
      const r = await proxy(requisicao(caminho));
      expect(r.status).toBe(307);
      expect(r.headers.get("location")).toBe("http://localhost:3000/login");
    }
    const comTokenInvalido = await proxy(requisicao("/painel", "invalido"));
    expect(comTokenInvalido.headers.get("set-cookie")).toMatch(/sessao=;/);
  });

  it("deixa passar rotas publicas e sessao valida", async () => {
    expect((await proxy(requisicao("/login"))).headers.get("x-middleware-next")).toBe("1");
    expect((await proxy(requisicao("/cookies"))).headers.get("x-middleware-next")).toBe("1");
    const { token } = await criarSessao(usuarioId);
    expect((await proxy(requisicao("/painel", token))).headers.get("x-middleware-next")).toBe("1");
    const noLogin = await proxy(requisicao("/login", token));
    expect(noLogin.headers.get("location")).toBe("http://localhost:3000/painel");
  });

  it("regrava o cookie quando a sessao e renovada", async () => {
    const { token } = await criarSessao(usuarioId);
    await db.sessao.updateMany({ data: { expiraEm: new Date(Date.now() + 10 * 60 * 1000) } });
    const r = await proxy(requisicao("/painel", token));
    const cookie = r.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`${nomeCookieSessao()}=${token}`);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
  });
});

describe("origem", () => {
  it("aceita apenas a propria origem", () => {
    const h = (o: Record<string, string>) => new Headers(o);
    expect(origemPermitida(h({ origin: "http://localhost:3000", host: "localhost:3000" }))).toBe(
      true,
    );
    expect(origemPermitida(h({ origin: "https://app.escola.br" }), "https://app.escola.br")).toBe(
      true,
    );
    expect(origemPermitida(h({ origin: "https://malicioso.com", host: "localhost:3000" }))).toBe(
      false,
    );
    expect(origemPermitida(h({ host: "localhost:3000" }))).toBe(false);
    expect(origemPermitida(h({ origin: "null", host: "localhost:3000" }))).toBe(false);
  });

  it("le o IP acrescentado pelo proxy confiavel, nunca o que o cliente escreveu", () => {
    // O cliente manda "1.2.3.4" forjado; o proxy reverso acrescenta o IP real no fim.
    const forjado = new Headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" });
    expect(ipDaRequisicao(forjado, 1)).toBe("5.6.7.8");
    // Dois proxies (CDN + nginx): vale a penultima entrada.
    expect(ipDaRequisicao(new Headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2, 3.3.3.3" }), 2)).toBe(
      "2.2.2.2",
    );
    // Lista menor que o numero de proxies: fica com a primeira, sem estourar.
    expect(ipDaRequisicao(new Headers({ "x-forwarded-for": "7.7.7.7" }), 3)).toBe("7.7.7.7");
    expect(ipDaRequisicao(new Headers({ "x-forwarded-for": " , 8.8.8.8 ," }), 1)).toBe("8.8.8.8");
    expect(ipDaRequisicao(new Headers({ "x-real-ip": "9.9.9.9" }))).toBe("9.9.9.9");
    expect(ipDaRequisicao(new Headers())).toBe("desconhecido");
  });
});
