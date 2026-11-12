import { describe, expect, it } from "vitest";
import {
  completarSemana,
  copiarSemana1,
  diaEditavel,
  doMes,
  gerarMes,
  impactoNoEstoque,
  limparMes,
  rotuloComProblemas,
  semanasDoMes,
  validarMes,
} from "@/domain/cardapio-mes";
import { CATALOGO_INICIAL } from "@/domain/catalogo";
import {
  GeracaoImpossivel,
  validarSemana,
  type Calendario,
  type EntregaPlano,
  type ItemCardapio,
} from "@/domain/menu-rules";

const ITENS: ItemCardapio[] = CATALOGO_INICIAL.map((item, i) => ({ id: `i${i}`, ...item }));
const porNome = (nome: string) => ITENS.find((i) => i.nome === nome)!;
const dia = (data: string, principal: string, bebida: string): EntregaPlano => ({
  data,
  itemPrincipal: porNome(principal),
  bebida: porNome(bebida),
});
const NATAL: Calendario = { "2026-12-25": false };
const NENHUM = new Set<string>();

describe("semanas do mes", () => {
  it("dezembro de 2026: Semana 1 comeca na segunda 30/11 e ha 5 semanas", () => {
    const semanas = semanasDoMes(2026, 12, NATAL);
    expect(semanas.map((s) => s.segunda)).toEqual([
      "2026-11-30",
      "2026-12-07",
      "2026-12-14",
      "2026-12-21",
      "2026-12-28",
    ]);
    expect(semanas[0].rotulo).toBe("Semana 1 · 30/11 a 04/12");
    expect(semanas[0].dias).toHaveLength(5);
  });

  it("mes que comeca no sabado: Semana 1 e a primeira com dia letivo", () => {
    expect(semanasDoMes(2026, 8, {})[0].segunda).toBe("2026-08-03");
  });

  it("primeira semana so com feriado no mes fica de fora", () => {
    const cal: Calendario = {
      "2026-12-01": false,
      "2026-12-02": false,
      "2026-12-03": false,
      "2026-12-04": false,
    };
    expect(semanasDoMes(2026, 12, cal)[0].segunda).toBe("2026-12-07");
  });

  it("mes sem dia letivo nao tem semanas", () => {
    const tudoFeriado = new Proxy({} as Record<string, boolean>, { get: () => false });
    expect(semanasDoMes(2027, 1, tudoFeriado)).toEqual([]);
  });

  it("sabado de reposicao entra na semana", () => {
    const semanas = semanasDoMes(2026, 12, { "2026-12-12": "LANCHE" });
    expect(semanas[1].dias.at(-1)).toBe("2026-12-12");
    expect(semanas[1].rotulo).toBe("Semana 2 · 07/12 a 12/12");
  });

  it("dia editavel: letivo, do mes e nao entregue", () => {
    expect(diaEditavel("2026-12-02", 2026, 12, NATAL, NENHUM)).toBe(true);
    expect(diaEditavel("2026-11-30", 2026, 12, NATAL, NENHUM)).toBe(false);
    expect(diaEditavel("2026-12-25", 2026, 12, NATAL, NENHUM)).toBe(false);
    expect(diaEditavel("2026-12-02", 2026, 12, NATAL, new Set(["2026-12-02"]))).toBe(false);
    expect(doMes("2026-12-31", 2026, 12)).toBe(true);
  });
});

describe("gerarMes", () => {
  it("preenche o mes respeitando a R4 com o dia do mes vizinho", () => {
    // 30/11 (novembro) ja tem Pao com carne: a quarta 02/12 nao pode repetir.
    const existentes = [dia("2026-11-30", "Pão com carne", "Suco de laranja")];
    for (let semente = 0; semente < 300; semente++) {
      const plano = gerarMes(2026, 12, NATAL, ITENS, existentes, NENHUM, semente);
      const semanas = semanasDoMes(2026, 12, NATAL);
      for (const v of validarMes(plano, semanas, 2026, 12, NATAL).values()) expect(v).toEqual([]);
      expect(plano.find((p) => p.data === "2026-11-30")).toEqual(existentes[0]);
      expect(plano.find((p) => p.data === "2026-12-02")!.itemPrincipal!.nome).not.toBe(
        "Pão com carne",
      );
      expect(plano.some((p) => p.data === "2026-12-25")).toBe(false);
    }
  });

  it("nao altera dias entregues nem dias ja preenchidos", () => {
    const fixo = dia("2026-12-07", "Empadinha", "Água de coco");
    const plano = gerarMes(2026, 12, NATAL, ITENS, [fixo], new Set(["2026-12-07"]), 7);
    expect(plano.find((p) => p.data === "2026-12-07")).toEqual(fixo);
  });

  it("varia os lanches entre semanas sempre que possivel", () => {
    const plano = gerarMes(2026, 12, NATAL, ITENS, [], NENHUM, 3);
    const semanas = semanasDoMes(2026, 12, NATAL);
    const lanches = semanas.map((s) =>
      s.dias
        .map((d) => plano.find((p) => p.data === d)?.itemPrincipal)
        .filter((i) => i?.categoria === "LANCHE")
        .map((i) => i!.id)
        .sort()
        .join(),
    );
    for (let i = 1; i < 4; i++) expect(lanches[i]).not.toBe(lanches[i - 1]);
  });

  it("com 6 lanches, semanas seguidas nao repetem lanche", () => {
    const itens = [
      ...ITENS,
      { id: "n1", nome: "Misto quente", categoria: "LANCHE" as const, compativelComLanche: true },
      { id: "n2", nome: "Esfiha", categoria: "LANCHE" as const, compativelComLanche: true },
    ];
    const plano = gerarMes(2026, 12, NATAL, itens, [], NENHUM, 5);
    const semanas = semanasDoMes(2026, 12, NATAL);
    const lanchesDa = (i: number) =>
      semanas[i].dias
        .map((d) => plano.find((p) => p.data === d)?.itemPrincipal)
        .filter((item) => item?.categoria === "LANCHE")
        .map((item) => item!.id);
    for (let i = 1; i < 4; i++) {
      const anterior = new Set(lanchesDa(i - 1));
      expect(lanchesDa(i).filter((id) => anterior.has(id))).toEqual([]);
    }
  });

  it("sabado de reposicao com lanche recebe lanche diferente dos da semana", () => {
    const cal: Calendario = { ...NATAL, "2026-12-12": "LANCHE" };
    const plano = gerarMes(2026, 12, cal, ITENS, [], NENHUM, 1);
    const semana = plano.filter((p) => p.data >= "2026-12-07" && p.data <= "2026-12-12");
    expect(semana).toHaveLength(6);
    expect(validarSemana(semana, cal)).toEqual([]);
  });

  it("catalogo insuficiente falha sem loop", () => {
    const poucos = ITENS.filter((i) => i.categoria !== "LANCHE" || i.nome.startsWith("Pão com c"));
    expect(() => gerarMes(2026, 12, NATAL, poucos, [], NENHUM, 1)).toThrow(GeracaoImpossivel);
  });
});

describe("copiar, limpar e validar", () => {
  const semanas = semanasDoMes(2026, 11, {});
  const semana1 = [
    dia("2026-11-02", "Pão com carne", "Suco de laranja"),
    dia("2026-11-03", "Maizena", "Achocolatado"),
    dia("2026-11-04", "Empadinha", "Suco de uva"),
    dia("2026-11-05", "Polvilho", "Vitamina"),
    dia("2026-11-06", "Pão com frango", "Água de coco"),
  ];

  it("copia a Semana 1 para os dias editaveis das demais", () => {
    const entregues = new Set(["2026-11-09"]);
    const original = dia("2026-11-09", "Pão com queijo e presunto", "Suco de maçã");
    const plano = copiarSemana1([...semana1, original], semanas, 2026, 11, {}, entregues);
    expect(plano.find((p) => p.data === "2026-11-09")).toEqual(original);
    expect(plano.find((p) => p.data === "2026-11-16")!.itemPrincipal!.nome).toBe("Pão com carne");
    expect(plano.find((p) => p.data === "2026-11-27")!.itemPrincipal!.nome).toBe("Pão com frango");
    // 30/11 e de novembro: tambem recebe a copia.
    expect(plano.find((p) => p.data === "2026-11-30")!.itemPrincipal!.nome).toBe("Pão com carne");
    for (const v of validarMes(plano, semanas, 2026, 11, {}).values()) expect(v).toEqual([]);
  });

  it("nao copia para dia de tipo diferente e mes sem semanas nao muda", () => {
    const cal: Calendario = { "2026-11-14": "BISCOITO" };
    const s = semanasDoMes(2026, 11, cal);
    const plano = copiarSemana1(semana1, s, 2026, 11, cal, NENHUM);
    expect(plano.some((p) => p.data === "2026-11-14")).toBe(false);
    expect(copiarSemana1(semana1, [], 2026, 11, {}, NENHUM)).toEqual(semana1);
  });

  it("limpar mantem entregues e dias do mes vizinho", () => {
    const vizinho = dia("2026-10-30", "Empadinha", "Suco de uva");
    const plano = limparMes([vizinho, ...semana1], 2026, 11, {}, new Set(["2026-11-02"]));
    expect(plano.map((p) => p.data)).toEqual(["2026-10-30", "2026-11-02"]);
  });

  it("rotulo da semana com problemas", () => {
    const repetido = [...semana1.slice(0, 2), dia("2026-11-04", "Pão com carne", "Suco de uva")];
    const v = validarMes(repetido, semanas, 2026, 11, {});
    expect(rotuloComProblemas(semanas[0], v.get(1)!)).toBe("Semana 1 · 1 problema");
    const dois = [...repetido, dia("2026-11-06", "Pão com carne", "Vitamina")];
    expect(rotuloComProblemas(semanas[0], validarMes(dois, semanas, 2026, 11, {}).get(1)!)).toBe(
      "Semana 1 · 3 problemas",
    );
    expect(rotuloComProblemas(semanas[1], v.get(2)!)).toBe(semanas[1].rotulo);
  });
});

describe("impacto no estoque", () => {
  const semanas = semanasDoMes(2026, 11, {});

  it("soma o consumo do mes e aponta a semana em que falta", () => {
    const plano = gerarMes(2026, 11, {}, ITENS, [], NENHUM, 9);
    const laranja = porNome("Suco de laranja").id;
    const saldos = new Map(ITENS.map((i) => [i.id, 100_000]));
    saldos.set(laranja, 300);
    const r = impactoNoEstoque(plano, semanas, 2026, 11, 300, saldos);
    expect(r.porCategoria.BEBIDA).toBe(300 * 21);
    expect(r.texto).toMatch(/^Este mês consome .* e 6\.300 bebidas\./);
    const usaLaranja = plano.filter((p) => p.bebida?.id === laranja).length;
    if (usaLaranja > 1) {
      expect(r.faltas[0].nome).toBe("Suco de laranja");
      expect(r.texto).toContain("Suco de laranja não é suficiente a partir da Semana");
    }
  });

  it("varios itens faltando e mes sem cardapio", () => {
    const plano = [dia("2026-11-02", "Pão com carne", "Suco de laranja")];
    const r = impactoNoEstoque(plano, semanas, 2026, 11, 1, new Map());
    expect(r.texto).toBe(
      "Este mês consome 1 lanche e 1 bebida. Pão com carne não é suficiente a partir da Semana 1. Outros 1 itens também faltam.",
    );
    expect(impactoNoEstoque([], semanas, 2026, 11, 300, new Map()).texto).toBe(
      "Este mês ainda não tem cardápio.",
    );
    const vazio = impactoNoEstoque(
      [
        { data: "2026-11-03", itemPrincipal: null, bebida: null },
        dia("2026-10-30", "Empadinha", "Suco de uva"),
      ],
      semanas,
      2026,
      11,
      1,
      new Map(),
    );
    expect(vazio.faltas).toEqual([]);
  });
});

describe("gerador com catalogo restrito", () => {
  it("sem semente e sem opcoes usa os padroes", () => {
    const plano = gerarMes(2026, 12, NATAL, ITENS, [], NENHUM);
    const semanas = semanasDoMes(2026, 12, NATAL);
    for (const v of validarMes(plano, semanas, 2026, 12, NATAL).values()) expect(v).toEqual([]);
    const semana = completarSemana("2026-12-07", NATAL, ITENS, [], ["2026-12-07", "2026-12-08"], 1);
    expect(semana).toHaveLength(2);
  });

  it("uma so bebida compativel e nenhuma incompativel: repete a bebida", () => {
    const itens = ITENS.filter((i) => i.categoria !== "BEBIDA" || i.nome === "Suco de laranja");
    const plano = gerarMes(2026, 12, NATAL, itens, [], NENHUM, 2);
    expect(
      plano
        .filter((p) => p.data.startsWith("2026-12"))
        .every((p) => p.bebida?.nome === "Suco de laranja"),
    ).toBe(true);
  });

  it("sem bebida compativel com lanche nao ha mes possivel", () => {
    const itens = ITENS.filter((i) => i.categoria !== "BEBIDA" || !i.compativelComLanche);
    expect(() => gerarMes(2026, 12, NATAL, itens, [], NENHUM, 2)).toThrow(GeracaoImpossivel);
  });
});

describe("casos de borda", () => {
  it("mes ja completo nao muda", () => {
    const completo = gerarMes(2026, 12, NATAL, ITENS, [], NENHUM, 4);
    expect(gerarMes(2026, 12, NATAL, ITENS, completo, NENHUM, 99)).toEqual(completo);
  });

  it("uma unica falta nao cita outros itens", () => {
    const semanas = semanasDoMes(2026, 11, {});
    const plano = [dia("2026-11-02", "Pão com carne", "Suco de laranja")];
    const saldos = new Map([[porNome("Suco de laranja").id, 10]]);
    expect(impactoNoEstoque(plano, semanas, 2026, 11, 5, saldos).texto).toBe(
      "Este mês consome 5 lanches e 5 bebidas. Pão com carne não é suficiente a partir da Semana 1.",
    );
  });
});

describe("mes vazio", () => {
  it("cada dia letivo sem cardapio e pendencia, mesmo em semana sem entrega", () => {
    const semanas = semanasDoMes(2026, 11, {});
    const v = validarMes([], semanas, 2026, 11, {});
    expect(v.get(2)).toHaveLength(5);
    expect(v.get(2)!.every((x) => x.pendente && x.codigo === "R1")).toBe(true);
    expect(v.get(1)![0].mensagem).toBe("Falta a entrega de segunda (02/11).");
  });
});
