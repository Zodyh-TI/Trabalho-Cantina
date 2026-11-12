import { describe, expect, it } from "vitest";
import {
  calcularMapa,
  desvioRefracao,
  escalaPara,
  mapaDataUrl,
  perfilSquircle,
  tabelaDeslocamento,
} from "@/lib/liquid-glass/displacement";

const pixel = (px: Uint8ClampedArray, w: number, x: number, y: number) => {
  const o = (y * w + x) * 4;
  return [px[o], px[o + 1], px[o + 2], px[o + 3]];
};

describe("perfil e refracao", () => {
  it("squircle convexo vai de 0 na borda a 1 no fim da faixa", () => {
    expect(perfilSquircle(0)).toBe(0);
    expect(perfilSquircle(1)).toBe(1);
    expect(perfilSquircle(0.5)).toBeGreaterThan(0.9);
    expect(perfilSquircle(-1)).toBe(0);
  });

  it("o desvio e para dentro e zera no fim da faixa (superficie plana)", () => {
    expect(desvioRefracao(0.3)).toBeGreaterThan(0);
    expect(Math.abs(desvioRefracao(1))).toBeLessThan(1e-3);
  });

  it("tabela normalizada com maximo 1", () => {
    const { valores, maximo } = tabelaDeslocamento(64);
    expect(maximo).toBeGreaterThan(0);
    expect(Math.max(...valores)).toBeCloseTo(1);
  });
});

describe("mapa de deslocamento", () => {
  const w = 200;
  const h = 60;
  const px = calcularMapa(w, h, 30);

  it("centro neutro (128, 128)", () => {
    expect(pixel(px, w, 100, 30)).toEqual([128, 128, 128, 255]);
  });

  it("perto da borda de cima desloca para baixo (para dentro)", () => {
    const [r, g] = pixel(px, w, 100, 3);
    expect(r).toBe(128);
    expect(g).toBeGreaterThan(128);
  });

  it("perto da borda de baixo desloca para cima", () => {
    expect(pixel(px, w, 100, 56)[1]).toBeLessThan(128);
  });

  it("canto arredondado: desloca na diagonal, para dentro", () => {
    const [r, g] = pixel(px, w, 12, 12);
    expect(pixel(px, w, 2, 2)).toEqual([128, 128, 128, 255]);
    expect(r).toBeGreaterThan(128);
    expect(g).toBeGreaterThan(128);
  });

  it("borda direita desloca para a esquerda", () => {
    const quadrado = calcularMapa(100, 100, 10);
    expect(pixel(quadrado, 100, 97, 50)[0]).toBeLessThan(128);
  });

  it("escala entre 40 e 80 e sem canvas no servidor", () => {
    expect(escalaPara(32, 32)).toBe(40);
    expect(escalaPara(600, 400)).toBe(80);
    expect(mapaDataUrl(10, 10, 5)).toBeNull();
  });
});
