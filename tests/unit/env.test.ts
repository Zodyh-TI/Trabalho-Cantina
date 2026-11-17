import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

describe("parseEnv", () => {
  it("aceita configuracao minima", () => {
    const env = parseEnv({ DATABASE_URL: "file:./dev.db" });
    expect(env.NODE_ENV).toBe("development");
  });

  it("diz qual variavel falta", () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
  });

  it("rejeita pepper curto", () => {
    expect(() => parseEnv({ DATABASE_URL: "x", AUTH_PEPPER: "curto" })).toThrow(/AUTH_PEPPER/);
  });

  it("valida os segredos do prontuario e exige os dois em producao", () => {
    const chave = Buffer.alloc(32, 1).toString("base64");
    const pepper = "p".repeat(32);
    expect(() =>
      parseEnv({ DATABASE_URL: "x", PRONTUARIO_PEPPER: "curto", PRONTUARIO_KEY: chave }),
    ).toThrow(/PRONTUARIO_PEPPER/);
    expect(() =>
      parseEnv({
        DATABASE_URL: "x",
        PRONTUARIO_PEPPER: pepper,
        PRONTUARIO_KEY: Buffer.alloc(16).toString("base64"),
      }),
    ).toThrow(/PRONTUARIO_KEY/);
    expect(() => parseEnv({ DATABASE_URL: "x", NODE_ENV: "production" })).toThrow(
      /PRONTUARIO_PEPPER.*PRONTUARIO_KEY|PRONTUARIO_KEY.*PRONTUARIO_PEPPER/,
    );
    expect(
      parseEnv({
        DATABASE_URL: "x",
        NODE_ENV: "production",
        PRONTUARIO_PEPPER: pepper,
        PRONTUARIO_KEY: chave,
      }).PRONTUARIO_KEY,
    ).toBe(chave);
  });
});
