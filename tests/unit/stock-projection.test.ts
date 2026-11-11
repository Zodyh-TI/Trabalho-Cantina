import { describe, expect, it } from "vitest";
import { somarDias } from "@/domain/datas";
import type { LoteSaldo } from "@/domain/estoque";
import {
  consumoMedio,
  estadoAvisoReposicao,
  OPCOES_PROJECAO_PADRAO,
  participacaoEstimada,
  projetarEstoque,
  ultimosDiasLetivos,
  type EntradaProjecao,
} from "@/domain/stock-projection";

// Quarta-feira, 11/11/2026. Calendario sem feriados, salvo quando o teste diz.
const HOJE = "2026-11-11";

const lote = (id: string, saldo: number, validade = "2027-06-01"): LoteSaldo => ({
  id,
  validade,
  saldo,
  custoUnitarioCentavos: 150,
  codigoLote: id.toUpperCase(),
});

/** 100 unidades por dia letivo desde setembro. */
function historico(desde = "2026-09-01"): Record<string, number> {
  const saidas: Record<string, number> = {};
  for (let d = desde; d < HOJE; d = somarDias(d, 1)) {
    const dia = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (dia !== 0 && dia !== 6) saidas[d] = 100;
  }
  return saidas;
}

function entrada(extra: Partial<EntradaProjecao> = {}): EntradaProjecao {
  return {
    hoje: HOJE,
    lotes: [lote("a", 1000)],
    saidasPorDia: historico(),
    inicioHistorico: "2026-09-01",
    calendario: {},
    fimSimulacao: "2027-06-30",
    planejado: {},
    hojeConsome: false,
    alunosPorDia: 300,
    participacaoEstimada: 0.25,
    ...extra,
  };
}

describe("consumo medio", () => {
  it("usa os ultimos 40 dias letivos de historico", () => {
    const c = consumoMedio(entrada(), OPCOES_PROJECAO_PADRAO);
    expect(c).toEqual({ media: 100, estimada: false, diasHistorico: 40 });
  });

  it("sem historico, estima por alunos e participacao e marca como estimada", () => {
    const p = projetarEstoque(entrada({ inicioHistorico: null, saidasPorDia: {} }));
    expect(p.estimada).toBe(true);
    expect(p.consumoMedio).toBe(75);
    expect(p.diasHistorico).toBe(0);
  });

  it("historico com menos de 10 dias letivos tambem e estimado", () => {
    const c = consumoMedio(entrada({ inicioHistorico: "2026-11-05" }), OPCOES_PROJECAO_PADRAO);
    expect(c.estimada).toBe(true);
    expect(c.diasHistorico).toBe(4);
  });

  it("dia letivo sem saida conta como zero na media", () => {
    const saidas = historico();
    delete saidas["2026-11-10"];
    const c = consumoMedio(entrada({ saidasPorDia: saidas }), OPCOES_PROJECAO_PADRAO);
    expect(c.media).toBeCloseTo((39 * 100) / 40);
  });

  it("janela configuravel", () => {
    const c = consumoMedio(entrada(), { ...OPCOES_PROJECAO_PADRAO, janelaMediaDiasLetivos: 12 });
    expect(c.diasHistorico).toBe(12);
  });

  it("ultimosDiasLetivos para no inicio do historico", () => {
    expect(ultimosDiasLetivos(HOJE, 40, {}, "2026-11-09")).toEqual(["2026-11-10", "2026-11-09"]);
  });
});

describe("projecao de ruptura", () => {
  it("1000 unidades a 100 por dia acabam no 11o dia letivo; pedido 30 dias antes", () => {
    const p = projetarEstoque(entrada());
    expect(p.ruptura).toBe("2026-11-26");
    expect(p.dataLimitePedido).toBe("2026-10-27");
    expect(p.cobertura).toBe(10);
    expect(p.saldoUtil).toBe(1000);
    // 60 dias letivos de consumo menos o saldo.
    expect(p.sugestaoPedido).toBe(5000);
    expect(p.serie[0]).toEqual({ data: "2026-11-12", saldo: 900 });
    expect(p.serie.at(-1)).toEqual({ data: "2026-11-26", saldo: 0 });
  });

  it("feriado no meio adia a ruptura (feriado nao consome)", () => {
    const p = projetarEstoque(entrada({ calendario: { "2026-11-20": false } }));
    expect(p.ruptura).toBe("2026-11-27");
  });

  it("item fora do cardapio planejado nao consome naqueles dias", () => {
    const p = projetarEstoque(entrada({ planejado: { "2026-11-12": 0, "2026-11-13": 0 } }));
    expect(p.ruptura).toBe("2026-11-30");
  });

  it("dia com cardapio usa a quantidade planejada", () => {
    const p = projetarEstoque(entrada({ planejado: { "2026-11-12": 950 } }));
    // Sobram 50, que nao cobrem os 100 do dia seguinte.
    expect(p.ruptura).toBe("2026-11-13");
  });

  it("lote que vence antes do uso sai do saldo e vira perda prevista", () => {
    const p = projetarEstoque(entrada({ lotes: [lote("a", 500, "2026-11-13"), lote("b", 1000)] }));
    expect(p.perdas).toEqual([
      { loteId: "a", codigoLote: "A", validade: "2026-11-13", quantidade: 300 },
    ]);
    expect(p.ruptura).toBe("2026-11-30");
  });

  it("recebimento novo empurra a ruptura", () => {
    const antes = projetarEstoque(entrada());
    const depois = projetarEstoque(entrada({ lotes: [lote("a", 1000), lote("b", 1000)] }));
    expect(depois.ruptura).toBe("2026-12-10");
    expect(depois.ruptura! > antes.ruptura!).toBe(true);
  });

  it("ano letivo terminando antes da ruptura: sem ruptura e sem aviso", () => {
    const p = projetarEstoque(entrada({ fimSimulacao: "2026-11-20" }));
    expect(p.ruptura).toBeNull();
    expect(p.dataLimitePedido).toBeNull();
    expect(p.cobertura).toBe(7);
    expect(estadoAvisoReposicao(p, HOJE, null, null)).toBe("NENHUM");
  });

  it("hoje ainda consome quando a entrega de hoje nao foi feita", () => {
    const p = projetarEstoque(entrada({ hojeConsome: true }));
    expect(p.serie[0].data).toBe(HOJE);
    expect(p.ruptura).toBe("2026-11-25");
  });

  it("dias sem necessidade nao causam ruptura mesmo com estoque zerado", () => {
    const planejado = Object.fromEntries(
      ["2026-11-12", "2026-11-13", "2026-11-16"].map((d) => [d, 0]),
    );
    const p = projetarEstoque(entrada({ lotes: [], planejado, fimSimulacao: "2026-11-16" }));
    expect(p.ruptura).toBeNull();
    expect(p.sugestaoPedido).toBe(0);
  });

  it("antecedencia e cobertura da sugestao configuraveis", () => {
    const p = projetarEstoque(
      entrada({ opcoes: { antecedenciaPedidoDias: 10, coberturaSugestaoDiasLetivos: 20 } }),
    );
    expect(p.dataLimitePedido).toBe("2026-11-16");
    expect(p.sugestaoPedido).toBe(1000);
  });
});

describe("aviso de reposicao", () => {
  const p = { ruptura: "2026-12-12", dataLimitePedido: "2026-11-12" };

  it("antes da data limite, nada", () => {
    expect(estadoAvisoReposicao(p, HOJE, null, null)).toBe("NENHUM");
  });

  it("a partir da data limite, aviso", () => {
    expect(estadoAvisoReposicao(p, "2026-11-12", null, null)).toBe("AVISO");
  });

  it("marcado como solicitado some ate o proximo recebimento", () => {
    expect(estadoAvisoReposicao(p, "2026-11-20", "2026-11-13", null)).toBe("SOLICITADO");
    expect(estadoAvisoReposicao(p, "2026-11-20", "2026-11-13", "2026-11-10")).toBe("SOLICITADO");
    expect(estadoAvisoReposicao(p, "2026-11-20", "2026-11-13", "2026-11-18")).toBe("AVISO");
  });

  it("a 7 dias da ruptura volta em vermelho, mesmo solicitado", () => {
    expect(estadoAvisoReposicao(p, "2026-12-05", "2026-11-13", null)).toBe("CRITICO");
    expect(estadoAvisoReposicao(p, "2026-12-05", null, null)).toBe("CRITICO");
  });

  it("sem ruptura, nada", () => {
    expect(estadoAvisoReposicao({ ruptura: null, dataLimitePedido: null }, HOJE, null, null)).toBe(
      "NENHUM",
    );
  });
});

describe("participacao estimada", () => {
  it("pelo cardapio planejado", () => {
    const dias = [
      { itemPrincipalId: "p1", bebidaId: "b1" },
      { itemPrincipalId: "p2", bebidaId: "b1" },
      { itemPrincipalId: "p3", bebidaId: "b2" },
      { itemPrincipalId: "p1", bebidaId: "b3" },
    ];
    expect(participacaoEstimada("b1", "BEBIDA", 7, dias)).toBe(0.5);
    expect(participacaoEstimada("p1", "LANCHE", 4, dias)).toBe(0.5);
  });

  it("sem cardapio, pelo catalogo", () => {
    expect(participacaoEstimada("x", "LANCHE", 4, [])).toBeCloseTo(0.15);
    expect(participacaoEstimada("x", "BISCOITO", 5, [])).toBeCloseTo(0.08);
    expect(participacaoEstimada("x", "BEBIDA", 5, [])).toBeCloseTo(0.2);
    expect(participacaoEstimada("x", "BEBIDA", 0, [])).toBe(0);
  });
});
