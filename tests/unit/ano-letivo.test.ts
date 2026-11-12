import { describe, expect, it } from "vitest";
import {
  avisoMeta,
  dentroDoAno,
  diasLetivosEntre,
  fimParaMeta,
  inicioParaCumpridos,
  resumoAnoLetivo,
  textoContador,
} from "@/domain/ano-letivo";
import type { Calendario } from "@/domain/menu-rules";

// Novembro de 2026: 02/11 segunda, 20/11 sexta (feriado).
const CAL: Calendario = { "2026-11-20": false };

describe("dias letivos", () => {
  it("conta segunda a sexta, sem feriado", () => {
    expect(diasLetivosEntre("2026-11-16", "2026-11-22", CAL)).toEqual([
      "2026-11-16",
      "2026-11-17",
      "2026-11-18",
      "2026-11-19",
    ]);
  });

  it("sabado de reposicao conta", () => {
    const cal: Calendario = { ...CAL, "2026-11-21": "LANCHE" };
    expect(diasLetivosEntre("2026-11-20", "2026-11-22", cal)).toEqual(["2026-11-21"]);
  });

  it("resumo: cumpridos antes de hoje, restantes a partir de hoje", () => {
    const ano = { inicio: "2026-11-02", fim: "2026-11-30", metaDias: 20 };
    const r = resumoAnoLetivo(ano, CAL, "2026-11-11");
    // 02/11 a 30/11: 21 dias uteis, menos o feriado = 20.
    expect(r).toEqual({ meta: 20, planejados: 20, cumpridos: 7, restantes: 13, faltamParaMeta: 0 });
    expect(textoContador(r)).toBe("7 de 20 dias letivos cumpridos · 13 restantes");
    expect(avisoMeta(r)).toBeNull();
  });

  it("feriado nao previsto deixa o ano abaixo da meta e gera aviso", () => {
    const ano = { inicio: "2026-11-02", fim: "2026-11-30", metaDias: 20 };
    const r = resumoAnoLetivo(ano, { ...CAL, "2026-11-23": false }, "2026-11-11");
    expect(r.faltamParaMeta).toBe(1);
    expect(avisoMeta(r)).toBe(
      "O ano letivo está com 19 dias planejados. Faltam 1 para a meta de 20.",
    );
  });

  it("dentro do ano", () => {
    const ano = { inicio: "2026-02-02", fim: "2026-12-04" };
    expect(dentroDoAno("2026-02-02", ano)).toBe(true);
    expect(dentroDoAno("2026-12-05", ano)).toBe(false);
    expect(dentroDoAno("2026-02-01", ano)).toBe(false);
  });

  it("fim para a meta e inicio para os cumpridos", () => {
    expect(fimParaMeta("2026-11-16", 4, CAL)).toBe("2026-11-19");
    expect(fimParaMeta("2026-11-16", 5, CAL)).toBe("2026-11-23");
    expect(inicioParaCumpridos("2026-11-23", 4, CAL)).toBe("2026-11-16");
  });

  it("calendario sem dias letivos nao trava", () => {
    const tudoFeriado = new Proxy({} as Record<string, boolean>, { get: () => false });
    expect(() => fimParaMeta("2026-01-05", 10, tudoFeriado)).toThrow("Não há 10 dias letivos");
    expect(() => inicioParaCumpridos("2026-01-05", 10, tudoFeriado)).toThrow(
      "Calendário sem dias letivos suficientes.",
    );
  });
});

describe("ultimo dia letivo", () => {
  it("numa segunda e a sexta; pula feriado; null sem dia letivo no limite", async () => {
    const { ultimoDiaLetivoAntes } = await import("@/domain/ano-letivo");
    expect(ultimoDiaLetivoAntes("2026-11-09", {}, "2026-10-01")).toBe("2026-11-06");
    expect(ultimoDiaLetivoAntes("2026-11-23", CAL, "2026-10-01")).toBe("2026-11-19");
    expect(ultimoDiaLetivoAntes("2026-11-11", {}, "2026-11-11")).toBeNull();
  });
});
