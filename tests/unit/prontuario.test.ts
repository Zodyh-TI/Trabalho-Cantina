import { describe, expect, it } from "vitest";
import {
  ERRO_PRONTUARIO,
  lerListaProntuarios,
  mascararProntuario,
  normalizarProntuario,
  padraoValido,
  validarProntuario,
} from "@/domain/prontuario";
import {
  chaveValida,
  cifrarProntuario,
  decifrarProntuario,
  hashProntuario,
  segredosDoAmbiente,
} from "@/lib/prontuario-cripto";

const SEGREDOS = {
  pepper: "pepper-de-teste-com-mais-de-32-caracteres",
  chave: Buffer.alloc(32, 7).toString("base64"),
};

describe("formato do prontuario", () => {
  it("normaliza maiusculas, espacos e hifens", () => {
    expect(normalizarProntuario(" cj 301-2345 ")).toBe("CJ3012345");
    expect(validarProntuario("cj3012345")).toBe("CJ3012345");
  });

  it("recusa formato invalido", () => {
    for (const v of ["", "CJ301234", "CJ30123456", "123012345", "C3012345X", "CJ30123A5"]) {
      expect(validarProntuario(v)).toBeNull();
    }
    expect(validarProntuario("A".repeat(50), ".*")).toBeNull();
    expect(ERRO_PRONTUARIO).toBe("Prontuário inválido. Use o formato CJ3012345.");
  });

  it("expressao configuravel; invalida cai no padrao do IFSP", () => {
    expect(validarProntuario("SP123456", "^[A-Z]{2}\\d{6}$")).toBe("SP123456");
    expect(padraoValido("([")).toBe(false);
    expect(padraoValido("")).toBe(false);
    expect(validarProntuario("CJ3012345", "([")).toBe("CJ3012345");
  });

  it("mascara para o operador e o PDF", () => {
    expect(mascararProntuario("CJ3012345")).toBe("CJ30•••45");
    expect(mascararProntuario("AB12")).toBe("A•••");
  });

  it("le CSV de uma coluna com cabecalho, aspas, BOM e repetidos", () => {
    const csv = '﻿prontuario\r\n"CJ3012345"\ncj3054321;Maria\n\nCJ3012345\nXX\n12\n';
    expect(lerListaProntuarios(csv)).toEqual({
      validos: ["CJ3012345", "CJ3054321"],
      recusadas: 2,
    });
  });
});

describe("hash e cifra", () => {
  it("hash HMAC e deterministico e nao contem o prontuario", () => {
    const h = hashProntuario("CJ3012345", SEGREDOS);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).toBe(hashProntuario("CJ3012345", SEGREDOS));
    expect(h).not.toBe(hashProntuario("CJ3012346", SEGREDOS));
    expect(h).not.toBe(
      hashProntuario("CJ3012345", { ...SEGREDOS, pepper: "outro-pepper-1234567890-abcdefghijk" }),
    );
  });

  it("AES-256-GCM: cifra diferente a cada vez, decifra com a chave certa", () => {
    const a = cifrarProntuario("CJ3012345", SEGREDOS);
    const b = cifrarProntuario("CJ3012345", SEGREDOS);
    expect(a).not.toBe(b);
    expect(a).not.toContain("CJ3012345");
    expect(decifrarProntuario(a, SEGREDOS)).toBe("CJ3012345");
    const outraChave = { ...SEGREDOS, chave: Buffer.alloc(32, 9).toString("base64") };
    expect(decifrarProntuario(a, outraChave)).toBeNull();
    const adulterado = a.slice(0, -2) + (a.endsWith("A") ? "BB" : "AA");
    expect(decifrarProntuario(adulterado, SEGREDOS)).toBeNull();
    expect(decifrarProntuario("lixo", SEGREDOS)).toBeNull();
  });

  it("valida a chave e exige os segredos", () => {
    expect(chaveValida(SEGREDOS.chave)).toBe(true);
    expect(chaveValida(Buffer.alloc(16).toString("base64"))).toBe(false);
    expect(() => segredosDoAmbiente({})).toThrow("PRONTUARIO_PEPPER");
    expect(() => segredosDoAmbiente({ PRONTUARIO_PEPPER: "x" })).toThrow("PRONTUARIO_KEY");
  });
});
