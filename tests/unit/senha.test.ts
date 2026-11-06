import { parseOptions } from "@node-rs/argon2";
import { describe, expect, it } from "vitest";
import { conferirSenha, gerarHashSenha, problemaNaSenhaNova } from "@/lib/senha";

describe("hash de senha", () => {
  it("usa Argon2id com os parametros da OWASP e salt aleatorio", async () => {
    const a = await gerarHashSenha("entrada-de-teste");
    const b = await gerarHashSenha("entrada-de-teste");
    expect(a.startsWith("$argon2id$")).toBe(true);
    expect(a).not.toBe(b);
    expect(a).not.toContain("entrada-de-teste");
    expect(parseOptions(a)).toMatchObject({ memoryCost: 19456, timeCost: 2, parallelism: 1 });
  });

  it("confere a senha certa e recusa a errada", async () => {
    const h = await gerarHashSenha("entrada-de-teste");
    expect(await conferirSenha(h, "entrada-de-teste")).toBe(true);
    expect(await conferirSenha(h, "entrada-errada")).toBe(false);
  });

  it("o pepper participa do hash", async () => {
    const h = await gerarHashSenha("entrada-de-teste", "pepper-de-teste-com-16");
    expect(await conferirSenha(h, "entrada-de-teste", "pepper-de-teste-com-16")).toBe(true);
    expect(await conferirSenha(h, "entrada-de-teste")).toBe(false);
    expect(await conferirSenha(h, "entrada-de-teste", "outro-pepper-qualquer")).toBe(false);
  });

  it("hash corrompido nao lanca, apenas recusa", async () => {
    expect(await conferirSenha("nao-e-um-hash", "entrada-de-teste")).toBe(false);
  });
});

describe("politica de senha nova", () => {
  it("exige 8 caracteres e recusa senhas comuns", () => {
    expect(problemaNaSenhaNova("abc1")).toMatch(/8 caracteres/);
    expect(problemaNaSenhaNova("12345678")).toMatch(/muito comum/);
    expect(problemaNaSenhaNova("Password1")).toMatch(/muito comum/);
    expect(problemaNaSenhaNova("zzzzzzzzzz")).toMatch(/fácil/);
    expect(problemaNaSenhaNova("x".repeat(129))).toMatch(/128/);
    expect(problemaNaSenhaNova("cantina do bloco b")).toBeNull();
  });
});
