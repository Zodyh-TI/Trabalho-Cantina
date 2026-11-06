import { describe, expect, it } from "vitest";
import {
  chaveSemana,
  dataPorExtenso,
  diaDaSemana,
  diasDoMes,
  diasUteisDaSemana,
  ehDataISO,
  ehFimDeSemana,
  formatarData,
  formatarDiaMes,
  hojeNaEscola,
  horaNaEscola,
  inicioDaSemana,
  nomeDoDia,
  paraDate,
  rotuloSemana,
  saudacao,
  semanaIso,
  somarDias,
} from "@/domain/datas";

describe("datas", () => {
  it("valida o formato aaaa-mm-dd", () => {
    expect(ehDataISO("2026-11-06")).toBe(true);
    expect(ehDataISO("2026-02-30")).toBe(false);
    expect(ehDataISO("06/11/2026")).toBe(false);
    expect(() => paraDate("ontem")).toThrow("Data invalida");
  });

  it("aritmetica sem fuso", () => {
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(somarDias("2026-03-01", -1)).toBe("2026-02-28");
    expect(diaDaSemana("2026-11-06")).toBe(5);
    expect(ehFimDeSemana("2026-11-07")).toBe(true);
    expect(ehFimDeSemana("2026-11-06")).toBe(false);
  });

  it("semana comeca na segunda", () => {
    expect(inicioDaSemana("2026-11-02")).toBe("2026-11-02");
    expect(inicioDaSemana("2026-11-06")).toBe("2026-11-02");
    expect(inicioDaSemana("2026-11-08")).toBe("2026-11-02");
    expect(diasUteisDaSemana("2026-11-04")).toEqual([
      "2026-11-02",
      "2026-11-03",
      "2026-11-04",
      "2026-11-05",
      "2026-11-06",
    ]);
  });

  it("numero da semana ISO", () => {
    expect(semanaIso("2026-11-06")).toEqual({ ano: 2026, semana: 45 });
    expect(semanaIso("2025-11-03")).toEqual({ ano: 2025, semana: 45 });
    expect(semanaIso("2027-01-01")).toEqual({ ano: 2026, semana: 53 });
    expect(semanaIso("2024-12-30")).toEqual({ ano: 2025, semana: 1 });
    expect(chaveSemana("2026-01-05")).toBe("2026-W02");
  });

  it("formatos de exibicao em pt-BR", () => {
    expect(formatarData("2026-11-06")).toBe("06/11/2026");
    expect(formatarDiaMes("2026-11-06")).toBe("06/11");
    expect(nomeDoDia("2026-11-04")).toBe("quarta");
    expect(rotuloSemana("2025-11-05")).toBe("Semana 45 · 03/11 a 07/11");
    expect(dataPorExtenso("2026-11-06")).toBe("sexta-feira, 6 de novembro de 2026");
    expect(dataPorExtenso("2026-11-07")).toBe("sábado, 7 de novembro de 2026");
  });

  it("hoje e hora no fuso de Sao Paulo", () => {
    // 02:30 UTC ainda e o dia anterior em Sao Paulo (UTC-3).
    const instante = new Date("2026-11-07T02:30:00Z");
    expect(hojeNaEscola(instante)).toBe("2026-11-06");
    expect(horaNaEscola(instante)).toBe(23);
    expect(hojeNaEscola()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(horaNaEscola()).toBeGreaterThanOrEqual(0);
  });

  it("saudacao pelo horario local", () => {
    expect(saudacao(new Date("2026-11-06T12:00:00Z"))).toBe("Bom dia");
    expect(saudacao(new Date("2026-11-06T17:00:00Z"))).toBe("Boa tarde");
    expect(saudacao(new Date("2026-11-06T23:00:00Z"))).toBe("Boa noite");
    expect(typeof saudacao()).toBe("string");
  });

  it("dias do mes", () => {
    expect(diasDoMes(2028, 2)).toHaveLength(29);
    expect(diasDoMes(2026, 11)[0]).toBe("2026-11-01");
    expect(diasDoMes(2026, 11).at(-1)).toBe("2026-11-30");
  });
});

describe("feriados do seed", () => {
  it("todas as datas sao validas e tem nome", async () => {
    const { FERIADOS } = await import("@/domain/feriados");
    for (const [data, nome] of Object.entries(FERIADOS)) {
      expect(ehDataISO(data)).toBe(true);
      expect(nome.length).toBeGreaterThan(2);
    }
  });
});
