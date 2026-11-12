import { describe, expect, it } from "vitest";
import {
  estadoValidade,
  formatarNumero,
  formatarReais,
  loteVencido,
  lotesFefo,
  planejarBaixa,
  rotuloValidade,
  type LoteSaldo,
} from "@/domain/estoque";

const HOJE = "2026-11-11";

const lote = (id: string, validade: string, saldo: number, custo = 100): LoteSaldo => ({
  id,
  validade,
  saldo,
  custoUnitarioCentavos: custo,
});

describe("baixa FEFO", () => {
  it("usa primeiro o lote que vence antes", () => {
    const r = planejarBaixa(
      [lote("b", "2026-12-30", 500, 200), lote("a", "2026-11-20", 100, 150)],
      300,
      HOJE,
    );
    expect(r).toEqual({
      ok: true,
      partes: [
        { loteId: "a", quantidade: 100, custoUnitarioCentavos: 150 },
        { loteId: "b", quantidade: 200, custoUnitarioCentavos: 200 },
      ],
      custoCentavos: 100 * 150 + 200 * 200,
    });
  });

  it("nunca usa lote vencido; lote que vence hoje ainda serve", () => {
    const lotes = [lote("venc", "2026-11-10", 1000), lote("hoje", HOJE, 50)];
    expect(lotesFefo(lotes, HOJE).map((l) => l.id)).toEqual(["hoje"]);
    expect(planejarBaixa(lotes, 300, HOJE)).toEqual({ ok: false, disponivel: 50, necessario: 300 });
  });

  it("ignora lotes zerados e desempata pela ordem do id", () => {
    const lotes = [
      lote("z", "2026-12-01", 10),
      lote("y", "2026-12-01", 10),
      lote("x", "2026-11-12", 0),
    ];
    expect(lotesFefo(lotes, HOJE).map((l) => l.id)).toEqual(["y", "z"]);
  });

  it("baixa de quantidade exata zera os lotes sem sobrar parte vazia", () => {
    const r = planejarBaixa(
      [lote("a", "2026-12-01", 100), lote("b", "2026-12-02", 100)],
      100,
      HOJE,
    );
    expect(r.ok && r.partes).toEqual([
      { loteId: "a", quantidade: 100, custoUnitarioCentavos: 100 },
    ]);
  });

  it("loteVencido compara com a data do uso", () => {
    expect(loteVencido("2026-11-10", HOJE)).toBe(true);
    expect(loteVencido(HOJE, HOJE)).toBe(false);
  });
});

describe("estado de validade", () => {
  it("classifica por prazo", () => {
    expect(estadoValidade("2026-11-10", HOJE)).toBe("VENCIDO");
    expect(estadoValidade("2026-11-18", HOJE)).toBe("CRITICO");
    expect(estadoValidade("2026-11-19", HOJE)).toBe("ATENCAO");
    expect(estadoValidade("2026-12-11", HOJE)).toBe("ATENCAO");
    expect(estadoValidade("2026-12-12", HOJE)).toBe("OK");
  });

  it("respeita prazos configurados", () => {
    expect(estadoValidade("2026-11-25", HOJE, 15, 3)).toBe("ATENCAO");
    expect(estadoValidade("2026-11-14", HOJE, 15, 3)).toBe("CRITICO");
  });

  it("rotulos", () => {
    expect(rotuloValidade("VENCIDO")).toBe("Vencido");
    expect(rotuloValidade("CRITICO")).toBe("Vence em até 7 dias");
    expect(rotuloValidade("ATENCAO", 15)).toBe("Vence em até 15 dias");
    expect(rotuloValidade("OK")).toBe("OK");
  });
});

describe("formatos", () => {
  it("moeda e numero no padrao brasileiro", () => {
    expect(formatarReais(123456).replace(/\s/g, " ")).toBe("R$ 1.234,56");
    expect(formatarNumero(1400)).toBe("1.400");
  });
});

describe("valores digitados", () => {
  it("le reais com virgula, ponto, prefixo e zero", async () => {
    const { lerReais, centavosParaTexto } = await import("@/domain/estoque");
    expect(lerReais("2,75")).toBe(275);
    expect(lerReais("2.75")).toBe(275);
    expect(lerReais("R$ 1.234,5")).toBe(123450);
    expect(lerReais("0")).toBe(0);
    expect(lerReais("")).toBeNull();
    expect(lerReais("abc")).toBeNull();
    expect(lerReais("1,234")).toBeNull();
    expect(centavosParaTexto(275)).toBe("2,75");
  });
});
