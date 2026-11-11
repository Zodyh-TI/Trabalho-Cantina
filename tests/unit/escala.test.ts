import { describe, expect, it } from "vitest";
import { escalaY } from "@/lib/escala";

describe("escala do eixo Y", () => {
  it("contagens tem marcas inteiras", () => {
    expect(escalaY(5, true).marcas).toEqual([0, 1, 2, 3, 4, 5]);
    expect(escalaY(1, true).marcas).toEqual([0, 1]);
    expect(escalaY(0, true).marcas).toEqual([0, 1]);
    expect(escalaY(12, true).marcas).toEqual([0, 5, 10, 15]);
    for (let m = 0; m <= 200; m++) {
      const { marcas, teto } = escalaY(m, true);
      expect(marcas.every(Number.isInteger)).toBe(true);
      expect(teto).toBeGreaterThanOrEqual(m);
      expect(marcas.length).toBeLessThanOrEqual(7);
    }
  });

  it("valores em centavos usam passos redondos", () => {
    expect(escalaY(103_200, false)).toEqual({
      teto: 125_000,
      marcas: [0, 25_000, 50_000, 75_000, 100_000, 125_000],
    });
  });
});
