import { describe, expect, it } from "vitest";
import {
  montarResumoMes,
  periodosDoMes,
  variacaoPercentual,
  type PeriodoMes,
} from "@/domain/resumo-mes";

const periodo = (p: Partial<PeriodoMes> = {}): PeriodoMes => ({
  gastoPorCategoria: { LANCHE: 0, BEBIDA: 0, BISCOITO: 0 },
  entregues: 0,
  planejadas: 0,
  quantidadeEntregue: 0,
  quantidadePlanejada: 0,
  ...p,
});

describe("resumo do mes", () => {
  it("gasto, categorias com percentual, custo por aluno, entregas e diferenca", () => {
    const atual = periodo({
      gastoPorCategoria: { LANCHE: 60_000, BEBIDA: 30_000, BISCOITO: 10_000 },
      entregues: 14,
      planejadas: 21,
      quantidadeEntregue: 4_185,
      quantidadePlanejada: 4_200,
    });
    const anterior = periodo({
      gastoPorCategoria: { LANCHE: 50_000, BEBIDA: 30_000, BISCOITO: 0 },
      entregues: 12,
      planejadas: 20,
      quantidadeEntregue: 3_600,
      quantidadePlanejada: 3_600,
    });
    const r = montarResumoMes(atual, anterior);
    expect(r.gasto).toBe(100_000);
    expect(r.variacaoGasto).toBe(25);
    expect(r.categorias).toEqual([
      { categoria: "LANCHE", valor: 60_000, percentual: 60, variacao: 20 },
      { categoria: "BEBIDA", valor: 30_000, percentual: 30, variacao: 0 },
      { categoria: "BISCOITO", valor: 10_000, percentual: 10, variacao: null },
    ]);
    expect(r.custoPorAluno).toBe(24); // 100.000 / 4.185
    expect(r.variacaoCustoPorAluno).toBe(9.1); // 24 sobre 22 (80.000 / 3.600)
    expect(r.entregues).toBe(14);
    expect(r.planejadas).toBe(21);
    expect(r.variacaoEntregues).toBe(2);
    expect(r.diferenca).toBe(-15);
    expect(r.variacaoDiferenca).toBe(-15);
  });

  it("sem entregas: custo por aluno nulo e percentuais zerados", () => {
    const r = montarResumoMes(periodo(), periodo());
    expect(r.custoPorAluno).toBeNull();
    expect(r.variacaoCustoPorAluno).toBeNull();
    expect(r.variacaoGasto).toBeNull();
    expect(r.categorias.every((c) => c.percentual === 0)).toBe(true);
    expect(variacaoPercentual(10, 0)).toBeNull();
  });

  it("periodos: mes atual ate hoje e o mesmo periodo do mes anterior", () => {
    expect(periodosDoMes("2026-11-17")).toEqual({
      atual: { inicio: "2026-11-01", fim: "2026-11-17", fimMes: "2026-11-30" },
      anterior: { inicio: "2026-10-01", fim: "2026-10-17", fimMes: "2026-10-31" },
    });
    // Janeiro compara com dezembro do ano anterior; 31/03 compara com 28/02.
    expect(periodosDoMes("2027-01-10").anterior).toEqual({
      inicio: "2026-12-01",
      fim: "2026-12-10",
      fimMes: "2026-12-31",
    });
    expect(periodosDoMes("2027-03-31").anterior.fim).toBe("2027-02-28");
  });
});
