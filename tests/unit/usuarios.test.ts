import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashSenha, verificarSenha } from "@/lib/auth";
import { db } from "@/lib/db";
import { criarSessao, validarSessao } from "@/lib/session";
import { tentarLogin } from "@/server/auth-service";
import {
  alterarUsuario,
  criarUsuario,
  gerarNovaSenha,
  gerarSenhaTemporaria,
  listarUsuarios,
} from "@/server/usuarios-service";

const DOMINIO = "@usuarios-teste.local";

async function criar(nome: string, papel: "ADMIN" | "OPERADOR") {
  return db.usuario.create({
    data: {
      nome,
      email: `${nome.toLowerCase()}${DOMINIO}`,
      papel,
      senhaHash: await hashSenha("senha-inicial-1"),
    },
  });
}

// Admins de outros arquivos de teste: desativados durante este arquivo e reativados no fim.
let outrosAdmins: string[] = [];
beforeAll(async () => {
  const ativos = await db.usuario.findMany({
    where: { papel: "ADMIN", ativo: true, NOT: { email: { endsWith: DOMINIO } } },
    select: { id: true },
  });
  outrosAdmins = ativos.map((u) => u.id);
});
afterAll(async () => {
  await db.usuario.deleteMany({ where: { email: { endsWith: DOMINIO } } });
  await db.usuario.updateMany({ where: { id: { in: outrosAdmins } }, data: { ativo: true } });
});

beforeEach(async () => {
  // Isola os testes: so os usuarios deste arquivo e nenhum outro admin ativo.
  await db.usuario.deleteMany({ where: { email: { endsWith: DOMINIO } } });
  await db.usuario.updateMany({ where: { papel: "ADMIN" }, data: { ativo: false } });
});

describe("usuarios", () => {
  it("senha temporaria tem 12 caracteres sem ambiguos", () => {
    const s = gerarSenhaTemporaria();
    expect(s).toMatch(/^[A-HJ-NP-Za-km-z2-9]{12}$/);
    expect(gerarSenhaTemporaria()).not.toBe(s);
  });

  it("operador nao lista, cria, altera nem redefine senha", async () => {
    const op = await criar("Op", "OPERADOR");
    const ator = { id: op.id, papel: op.papel };
    expect(await listarUsuarios(ator)).toBeNull();
    const negado = { ok: false, erro: "Apenas administradores gerenciam usuários." };
    expect(await criarUsuario({ nome: "X", email: `x${DOMINIO}`, papel: "ADMIN" }, ator)).toEqual(
      negado,
    );
    expect(await alterarUsuario({ id: op.id, papel: "ADMIN" }, ator)).toEqual(negado);
    expect(await gerarNovaSenha({ id: op.id }, ator)).toEqual(negado);
    expect((await db.usuario.findUnique({ where: { id: op.id } }))!.papel).toBe("OPERADOR");
  });

  it("cria com troca obrigatoria e senha temporaria valida", async () => {
    const admin = await criar("Adm", "ADMIN");
    const r = await criarUsuario(
      { nome: "Nova", email: `NOVA${DOMINIO}`, papel: "OPERADOR" },
      { id: admin.id, papel: "ADMIN" },
    );
    expect(r.ok && r.senhaTemporaria).toHaveLength(12);
    const salvo = await db.usuario.findUnique({ where: { email: `nova${DOMINIO}` } });
    expect(salvo?.deveTrocarSenha).toBe(true);
    expect(await verificarSenha(salvo!.senhaHash, r.ok ? r.senhaTemporaria! : "")).toBe(true);
    const repetido = await criarUsuario(
      { nome: "Nova", email: `nova${DOMINIO}`, papel: "OPERADOR" },
      { id: admin.id, papel: "ADMIN" },
    );
    expect(repetido).toEqual({ ok: false, erro: "Já existe um usuário com esse e-mail." });
  });

  it("admin nao se desativa e o ultimo admin nao perde o papel", async () => {
    const admin = await criar("Unico", "ADMIN");
    const ator = { id: admin.id, papel: "ADMIN" as const };
    expect(await alterarUsuario({ id: admin.id, ativo: false }, ator)).toEqual({
      ok: false,
      erro: "Você não pode desativar o próprio usuário.",
    });
    expect(await alterarUsuario({ id: admin.id, papel: "OPERADOR" }, ator)).toEqual({
      ok: false,
      erro: "É preciso manter pelo menos um administrador ativo.",
    });
    const outro = await criar("Segundo", "ADMIN");
    expect(
      (await alterarUsuario({ id: admin.id, papel: "OPERADOR" }, { id: outro.id, papel: "ADMIN" }))
        .ok,
    ).toBe(true);
  });

  it("desativar encerra as sessoes e impede o login", async () => {
    const admin = await criar("Chefe", "ADMIN");
    const op = await criar("Saida", "OPERADOR");
    const { token } = await criarSessao(op.id);
    expect(await validarSessao(token)).not.toBeNull();
    const r = await alterarUsuario({ id: op.id, ativo: false }, { id: admin.id, papel: "ADMIN" });
    expect(r.ok).toBe(true);
    expect(await db.sessao.count({ where: { usuarioId: op.id } })).toBe(0);
    const login = await tentarLogin({ email: op.email, senha: "senha-inicial-1", ip: "10.9.9.9" });
    expect(login).toEqual({ ok: false, motivo: "credenciais" });
  });

  it("sessao de usuario inativo deixa de valer", async () => {
    const op = await criar("Sumiu", "OPERADOR");
    const { token } = await criarSessao(op.id);
    await db.usuario.update({ where: { id: op.id }, data: { ativo: false } });
    expect(await validarSessao(token)).toBeNull();
  });

  it("nova senha temporaria obriga a troca e encerra sessoes; login grava o ultimo acesso", async () => {
    const admin = await criar("Gestor", "ADMIN");
    const op = await criar("Esqueceu", "OPERADOR");
    await criarSessao(op.id);
    const r = await gerarNovaSenha({ id: op.id }, { id: admin.id, papel: "ADMIN" });
    expect(r.ok).toBe(true);
    expect(await db.sessao.count({ where: { usuarioId: op.id } })).toBe(0);
    const login = await tentarLogin({
      email: op.email,
      senha: r.ok ? r.senhaTemporaria! : "",
      ip: "10.9.9.8",
    });
    expect(login.ok).toBe(true);
    const salvo = await db.usuario.findUnique({ where: { id: op.id } });
    expect(salvo?.deveTrocarSenha).toBe(true);
    expect(salvo?.ultimoAcessoEm).toBeInstanceOf(Date);
  });
});
