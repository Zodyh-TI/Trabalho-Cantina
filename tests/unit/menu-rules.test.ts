import { describe, expect, it } from "vitest";
import { CATALOGO_INICIAL } from "@/domain/catalogo";
import { somarDias } from "@/domain/datas";
import {
  AVISO_POUCOS_LANCHES,
  GeracaoImpossivel,
  avisoCatalogo,
  criarAleatorio,
  diasDaSemanaLetiva,
  ehLetivo,
  gerarSemana,
  opcoesDoCampo,
  tipoDoDia,
  validarDia,
  validarSemana,
  type Calendario,
  type EntregaPlano,
  type ItemCardapio,
} from "@/domain/menu-rules";

const ITENS: ItemCardapio[] = CATALOGO_INICIAL.map((item, i) => ({ id: `i${i}`, ...item }));
const item = (nome: string): ItemCardapio => {
  const encontrado = ITENS.find((i) => i.nome === nome);
  if (!encontrado) throw new Error(`item ${nome}`);
  return encontrado;
};

// Semana 45 de 2026: segunda 02/11 a sexta 06/11.
const SEG = "2026-11-02";
const TER = "2026-11-03";
const QUA = "2026-11-04";
const QUI = "2026-11-05";
const SEX = "2026-11-06";
const SAB = "2026-11-07";
const SEM_FERIADOS: Calendario = {};

const dia = (data: string, principal: string | null, bebida: string | null): EntregaPlano => ({
  data,
  itemPrincipal: principal ? item(principal) : null,
  bebida: bebida ? item(bebida) : null,
});

/** Semana de exemplo do enunciado. */
const semanaValida = (): EntregaPlano[] => [
  dia(SEG, "Pão com carne", "Suco de laranja"),
  dia(TER, "Polvilho", "Vitamina"),
  dia(QUA, "Empadinha", "Suco de uva de soja"),
  dia(QUI, "Maizena", "Achocolatado"),
  dia(SEX, "Pão com queijo e presunto", "Água de coco"),
];

const codigos = (v: { codigo: string }[]) => v.map((x) => x.codigo);

describe("tipoDoDia e ehLetivo", () => {
  it("segunda, quarta e sexta levam lanche; terca e quinta, biscoito", () => {
    expect([SEG, TER, QUA, QUI, SEX].map((d) => tipoDoDia(d))).toEqual([
      "LANCHE",
      "BISCOITO",
      "LANCHE",
      "BISCOITO",
      "LANCHE",
    ]);
    expect(tipoDoDia(SAB)).toBeNull();
    expect(tipoDoDia("2026-11-08")).toBeNull();
  });

  it("dia util sem registro e letivo; fim de semana nunca e", () => {
    expect(ehLetivo(SEG, {})).toBe(true);
    expect(ehLetivo(SEG, { [SEG]: false })).toBe(false);
    expect(ehLetivo(SAB, { [SAB]: true })).toBe(false);
  });
});

describe("validarSemana", () => {
  it("aceita a semana de exemplo", () => {
    expect(validarSemana(semanaValida(), SEM_FERIADOS)).toEqual([]);
  });

  it("R4: bloqueia lanche repetido e cita o dia anterior", () => {
    const semana = semanaValida();
    semana[0] = dia(SEG, "Pão com frango", "Suco de laranja");
    semana[2] = dia(QUA, "Pão com frango", "Suco de uva");
    const v = validarSemana(semana, SEM_FERIADOS);
    expect(v).toHaveLength(1);
    expect(v[0]).toMatchObject({ codigo: "R4", data: QUA, campo: "itemPrincipal" });
    expect(v[0].mensagem).toBe("Pão com frango já está na segunda (02/11). Escolha outro lanche.");
  });

  it("R4: lanche pode repetir em semanas diferentes", () => {
    const proxima = semanaValida().map((e) => ({ ...e, data: somarDias(e.data, 7) }));
    expect(proxima.map((e) => e.data)).toEqual([
      "2026-11-09",
      "2026-11-10",
      "2026-11-11",
      "2026-11-12",
      "2026-11-13",
    ]);
    expect(validarSemana([...semanaValida(), ...proxima], SEM_FERIADOS)).toEqual([]);
  });

  it("R5: vitamina na segunda", () => {
    const semana = semanaValida();
    semana[0] = dia(SEG, "Pão com carne", "Vitamina");
    const v = validarSemana(semana, SEM_FERIADOS);
    expect(codigos(v)).toEqual(["R5"]);
    expect(v[0].mensagem).toBe("Vitamina não pode acompanhar lanche.");
  });

  it("R5: achocolatado na sexta", () => {
    const semana = semanaValida();
    semana[4] = dia(SEX, "Pão com queijo e presunto", "Achocolatado");
    expect(validarSemana(semana, SEM_FERIADOS)).toMatchObject([
      { codigo: "R5", data: SEX, campo: "bebida" },
    ]);
  });

  it("R5: vitamina em dia de lanche mesmo sem lanche escolhido", () => {
    expect(validarDia(dia(SEG, null, "Vitamina"), SEM_FERIADOS)).toMatchObject([
      { codigo: "R1", pendente: true, campo: "itemPrincipal" },
      { codigo: "R5", campo: "bebida" },
    ]);
  });

  it("R2: biscoito na quarta", () => {
    const semana = semanaValida();
    semana[2] = dia(QUA, "Cream Cracker", "Suco de uva");
    const v = validarSemana(semana, SEM_FERIADOS);
    expect(v).toMatchObject([{ codigo: "R2", data: QUA, campo: "itemPrincipal" }]);
    expect(v[0].mensagem).toBe("Quarta (04/11) leva lanche, não biscoito.");
  });

  it("R3: lanche na terca, inclusive com bebida proibida", () => {
    const semana = semanaValida();
    semana[1] = dia(TER, "Pão com frango", "Suco de uva");
    expect(codigos(validarSemana(semana, SEM_FERIADOS))).toEqual(["R3"]);

    semana[1] = dia(TER, "Pão com frango", "Vitamina");
    expect(codigos(validarSemana(semana, SEM_FERIADOS))).toEqual(["R3", "R5"]);
  });

  it("R2 e R3: item que nao e bebida no campo de bebida", () => {
    expect(validarDia(dia(SEG, "Pão com carne", "Maizena"), SEM_FERIADOS)).toMatchObject([
      { codigo: "R2", campo: "bebida", mensagem: "Maizena não é bebida." },
    ]);
    expect(validarDia(dia(TER, "Maizena", "Empadinha"), SEM_FERIADOS)).toMatchObject([
      { codigo: "R3", campo: "bebida" },
    ]);
  });

  it("R1: dia letivo sem entrega e campos vazios aparecem como pendencia", () => {
    const semana = semanaValida().filter((e) => e.data !== QUI);
    semana[0] = dia(SEG, null, null);
    const v = validarSemana(semana, SEM_FERIADOS);
    expect(v.every((x) => x.codigo === "R1" && x.pendente)).toBe(true);
    expect(v.map((x) => x.mensagem)).toEqual([
      "Escolha o lanche de segunda (02/11).",
      "Escolha a bebida de segunda (02/11).",
      "Falta a entrega de quinta (05/11).",
    ]);
  });

  it("R1: dia nao letivo nao aceita entrega", () => {
    const calendario = { [QUA]: false };
    const v = validarSemana(semanaValida(), calendario);
    expect(v).toMatchObject([{ codigo: "R1", data: QUA }]);
    expect(v[0].mensagem).toBe("Quarta (04/11) não é dia letivo. Não há entrega nesse dia.");
    expect(v[0].pendente).toBeUndefined();
  });

  it("R1: fim de semana nao aceita entrega", () => {
    const v = validarSemana([...semanaValida(), dia(SAB, "Pão com frango", "Suco de uva")], {});
    expect(v).toMatchObject([{ codigo: "R1", data: SAB }]);
  });

  it("R6: duas entregas na mesma data", () => {
    const semana = [...semanaValida(), dia(TER, "Maizena", "Suco de uva")];
    const v = validarSemana(semana, SEM_FERIADOS);
    expect(v).toMatchObject([{ codigo: "R6", data: TER }]);
    expect(v[0].mensagem).toBe("Já existe uma entrega na terça (03/11).");

    const sabado = validarSemana([dia(SAB, null, null), dia(SAB, null, null)], {});
    expect(sabado.find((x) => x.codigo === "R6")?.mensagem).toBe(
      "Já existe uma entrega no sábado (07/11).",
    );
  });

  it("R7: feriado na quarta nao remaneja o lanche e R4 continua valendo", () => {
    const calendario = { [QUA]: false };
    const semana = semanaValida().filter((e) => e.data !== QUA);
    expect(validarSemana(semana, calendario)).toEqual([]);

    // Remanejar o lanche da quarta para a quinta e proibido.
    semana[2] = dia(QUI, "Empadinha", "Suco de uva");
    expect(codigos(validarSemana(semana, calendario))).toEqual(["R3"]);

    // Lanche repetido entre segunda e sexta continua bloqueado.
    const repetido = semanaValida().filter((e) => e.data !== QUA);
    repetido[3] = dia(SEX, "Pão com carne", "Água de coco");
    expect(codigos(validarSemana(repetido, calendario))).toEqual(["R4"]);
  });

  it("semana com 2 dias letivos", () => {
    const calendario = { [SEG]: false, [TER]: false, [QUI]: false };
    const semana = [dia(QUA, "Empadinha", "Suco de uva"), dia(SEX, "Pão com carne", "Suco de uva")];
    expect(validarSemana(semana, calendario)).toEqual([]);
    semana[1] = dia(SEX, "Empadinha", "Suco de uva");
    expect(codigos(validarSemana(semana, calendario))).toEqual(["R4"]);
  });

  it("entrega em dia nao letivo nao conta para repeticao", () => {
    const calendario = { [SEG]: false };
    const semana = semanaValida();
    semana[2] = dia(QUA, "Pão com carne", "Suco de uva");
    expect(codigos(validarSemana(semana, calendario))).toEqual(["R1"]);
  });

  it("biscoito e bebida podem repetir por padrao", () => {
    const semana = semanaValida();
    semana[1] = dia(TER, "Maizena", "Suco de laranja");
    expect(validarSemana(semana, SEM_FERIADOS)).toEqual([]);
  });

  it("biscoito repetido e bloqueado quando a opcao esta desligada", () => {
    const semana = semanaValida();
    semana[1] = dia(TER, "Maizena", "Vitamina");
    const opcoes = { permitirRepetirBiscoito: false, permitirRepetirBebida: true };
    const v = validarSemana(semana, SEM_FERIADOS, opcoes);
    expect(v).toMatchObject([{ codigo: "R4", data: QUI, campo: "itemPrincipal" }]);
    expect(v[0].mensagem).toBe("Maizena já está na terça (03/11). Escolha outro biscoito.");
  });

  it("bebida repetida e bloqueada quando a opcao esta desligada", () => {
    const semana = semanaValida();
    semana[2] = dia(QUA, "Empadinha", "Suco de laranja");
    const opcoes = { permitirRepetirBiscoito: true, permitirRepetirBebida: false };
    const v = validarSemana(semana, SEM_FERIADOS, opcoes);
    expect(v).toMatchObject([{ codigo: "R4", data: QUA, campo: "bebida" }]);
    expect(v[0].mensagem).toBe("Suco de laranja já está na segunda (02/11). Escolha outra bebida.");
  });

  it("lista vazia nao tem violacao", () => {
    expect(validarSemana([], SEM_FERIADOS)).toEqual([]);
  });
});

describe("opcoesDoCampo", () => {
  it("desabilita vitamina e achocolatado em dia de lanche", () => {
    const opcoes = opcoesDoCampo(SEG, "bebida", semanaValida(), ITENS);
    const vitamina = opcoes.find((o) => o.item.nome === "Vitamina");
    expect(vitamina).toMatchObject({ desabilitado: true, motivo: "Não pode acompanhar lanche" });
    expect(opcoes.filter((o) => !o.desabilitado)).toHaveLength(5);
  });

  it("libera todas as bebidas em dia de biscoito", () => {
    const opcoes = opcoesDoCampo(TER, "bebida", semanaValida(), ITENS);
    expect(opcoes).toHaveLength(7);
    expect(opcoes.every((o) => !o.desabilitado)).toBe(true);
  });

  it("desabilita lanche ja usado com o dia", () => {
    const opcoes = opcoesDoCampo(QUA, "itemPrincipal", semanaValida(), ITENS);
    expect(opcoes.map((o) => o.item.categoria)).toEqual(["LANCHE", "LANCHE", "LANCHE", "LANCHE"]);
    expect(opcoes.find((o) => o.item.nome === "Pão com carne")).toMatchObject({
      desabilitado: true,
      motivo: "Usado na segunda (02/11)",
    });
    // O proprio dia nao bloqueia o item escolhido nele.
    expect(opcoes.find((o) => o.item.nome === "Empadinha")?.desabilitado).toBe(false);
  });

  it("ignora dias de outra semana e itens inativos", () => {
    const outraSemana = [dia("2026-11-09", "Pão com frango", "Suco de uva")];
    const itens = ITENS.map((i) => (i.nome === "Empadinha" ? { ...i, ativo: false } : i));
    const opcoes = opcoesDoCampo(SEG, "itemPrincipal", outraSemana, itens);
    expect(opcoes).toHaveLength(3);
    expect(opcoes.every((o) => !o.desabilitado)).toBe(true);
  });

  it("respeita as opcoes de repeticao de biscoito e bebida", () => {
    const plano = [dia(SEG, null, "Suco de uva"), dia(TER, "Maizena", null)];
    const proibir = { permitirRepetirBiscoito: false, permitirRepetirBebida: false };
    expect(
      opcoesDoCampo(QUI, "itemPrincipal", plano, ITENS, proibir).find(
        (o) => o.item.nome === "Maizena",
      ),
    ).toMatchObject({ desabilitado: true, motivo: "Usado na terça (03/11)" });
    expect(
      opcoesDoCampo(QUA, "bebida", plano, ITENS, proibir).find(
        (o) => o.item.nome === "Suco de uva",
      ),
    ).toMatchObject({ desabilitado: true });
    expect(
      opcoesDoCampo(QUI, "itemPrincipal", plano, ITENS).find((o) => o.item.nome === "Maizena")
        ?.desabilitado,
    ).toBe(false);
  });

  it("fim de semana nao tem opcoes", () => {
    expect(opcoesDoCampo(SAB, "bebida", [], ITENS)).toEqual([]);
  });
});

describe("gerarSemana", () => {
  it("1.000 execucoes sem nenhuma violacao", () => {
    for (let semente = 0; semente < 1000; semente++) {
      const semana = gerarSemana(SEG, SEM_FERIADOS, ITENS, semente);
      expect(semana).toHaveLength(5);
      expect(validarSemana(semana, SEM_FERIADOS)).toEqual([]);
      // Com o catalogo inicial, nenhuma bebida precisa repetir.
      expect(new Set(semana.map((e) => e.bebida!.id)).size).toBe(5);
      expect(semana[1].itemPrincipal!.id).not.toBe(semana[3].itemPrincipal!.id);
    }
  });

  it("1.000 execucoes com feriados aleatorios e opcoes restritivas", () => {
    const aleatorio = criarAleatorio(42);
    const restrito = { permitirRepetirBiscoito: false, permitirRepetirBebida: false };
    for (let i = 0; i < 1000; i++) {
      const calendario: Record<string, boolean> = {};
      for (const d of [SEG, TER, QUA, QUI, SEX]) if (aleatorio() < 0.3) calendario[d] = false;
      const semana = gerarSemana(QUI, calendario, ITENS, i, restrito);
      expect(validarSemana(semana, calendario, restrito)).toEqual([]);
      expect(semana.every((e) => calendario[e.data] !== false)).toBe(true);
    }
  });

  it("mesma semente gera a mesma semana; sem semente usa uma aleatoria", () => {
    expect(gerarSemana(SEG, {}, ITENS, 7)).toEqual(gerarSemana(SEG, {}, ITENS, 7));
    expect(validarSemana(gerarSemana(SEG, {}, ITENS), {})).toEqual([]);
  });

  it("feriado na quarta gera 4 entregas", () => {
    const semana = gerarSemana(SEG, { [QUA]: false }, ITENS, 1);
    expect(semana.map((e) => e.data)).toEqual([SEG, TER, QUI, SEX]);
  });

  it("nao usa itens inativos", () => {
    const itens = ITENS.map((i) => (i.nome === "Pão com carne" ? { ...i, ativo: false } : i));
    for (let s = 0; s < 50; s++) {
      expect(
        gerarSemana(SEG, {}, itens, s).some((e) => e.itemPrincipal!.nome === "Pão com carne"),
      ).toBe(false);
    }
  });

  it("falha com mensagem clara quando o catalogo nao permite", () => {
    const sem = (pred: (i: ItemCardapio) => boolean) => ITENS.filter((i) => !pred(i));
    const lanches = ITENS.filter((i) => i.categoria === "LANCHE").slice(0, 2);

    expect(() =>
      gerarSemana(SEG, {}, [...sem((i) => i.categoria === "LANCHE"), ...lanches], 1),
    ).toThrow("São necessários 3 lanches ativos diferentes e há 2.");
    expect(() =>
      gerarSemana(
        SEG,
        {},
        sem((i) => i.categoria === "BISCOITO"),
        1,
      ),
    ).toThrow("Não há biscoitos ativos no catálogo.");
    expect(() =>
      gerarSemana(
        SEG,
        {},
        sem((i) => i.categoria === "BEBIDA" && i.compativelComLanche),
        1,
      ),
    ).toThrow("Não há bebidas ativas que possam acompanhar lanche.");

    const soTercaQuinta = { [SEG]: false, [QUA]: false, [SEX]: false };
    expect(() =>
      gerarSemana(
        SEG,
        soTercaQuinta,
        sem((i) => i.categoria === "BEBIDA"),
        1,
      ),
    ).toThrow("Não há bebidas ativas no catálogo.");
    expect(() => gerarSemana(SEG, {}, [], 1)).toThrow(GeracaoImpossivel);
  });

  it("repete bebida quando o catalogo e pequeno e a regra permite", () => {
    const umaBebida = ITENS.filter((i) => i.categoria !== "BEBIDA" || i.nome === "Suco de uva");
    const semana = gerarSemana(SEG, {}, umaBebida, 3);
    expect(new Set(semana.map((e) => e.bebida!.nome))).toEqual(new Set(["Suco de uva"]));
    expect(validarSemana(semana, {})).toEqual([]);

    const soTercaQuinta = { [SEG]: false, [QUA]: false, [SEX]: false };
    expect(gerarSemana(SEG, soTercaQuinta, umaBebida, 3).map((e) => e.bebida!.nome)).toEqual([
      "Suco de uva",
      "Suco de uva",
    ]);
  });

  it("usa bebida compativel no biscoito quando nao ha outra livre", () => {
    const soCompativeis = ITENS.filter(
      (i) => i.categoria !== "BEBIDA" || (i.compativelComLanche && i.nome !== "Água de coco"),
    );
    const semana = gerarSemana(SEG, {}, soCompativeis, 5);
    expect(validarSemana(semana, {})).toEqual([]);
    expect(new Set(semana.map((e) => e.bebida!.id)).size).toBe(4);
  });

  it("falha quando a opcao proibe repetir e nao ha itens suficientes", () => {
    const umBiscoito = ITENS.filter((i) => i.categoria !== "BISCOITO" || i.nome === "Polvilho");
    expect(() =>
      gerarSemana(SEG, {}, umBiscoito, 1, {
        permitirRepetirBiscoito: false,
        permitirRepetirBebida: true,
      }),
    ).toThrow("Polvilho já está na terça (03/11). Escolha outro biscoito.");
  });
});

describe("v2: sabado de reposicao", () => {
  const CAL_LANCHE: Calendario = { [SAB]: "LANCHE" };

  it("sabado de reposicao e letivo e tem o tipo escolhido", () => {
    expect(ehLetivo(SAB, CAL_LANCHE)).toBe(true);
    expect(tipoDoDia(SAB, CAL_LANCHE)).toBe("LANCHE");
    expect(tipoDoDia(SAB, { [SAB]: "BISCOITO" })).toBe("BISCOITO");
    expect(tipoDoDia(SAB)).toBeNull();
    expect(diasDaSemanaLetiva(SEG, CAL_LANCHE)).toEqual([SEG, TER, QUA, QUI, SEX, SAB]);
    expect(diasDaSemanaLetiva(SEG, SEM_FERIADOS)).toEqual([SEG, TER, QUA, QUI, SEX]);
  });

  it("sabado com lanche entra na R4 da semana", () => {
    const semana = [...semanaValida(), dia(SAB, "Pão com carne", "Suco de maçã")];
    const v = validarSemana(semana, CAL_LANCHE);
    expect(v).toMatchObject([{ codigo: "R4", data: SAB, campo: "itemPrincipal" }]);
    const ok = [...semanaValida(), dia(SAB, "Pão com frango", "Suco de maçã")];
    expect(validarSemana(ok, CAL_LANCHE)).toEqual([]);
  });

  it("sabado de reposicao vazio e pendencia; com lanche, R5 vale", () => {
    expect(validarSemana(semanaValida(), CAL_LANCHE)).toMatchObject([
      { codigo: "R1", data: SAB, pendente: true },
    ]);
    expect(validarDia(dia(SAB, "Pão com frango", "Vitamina"), CAL_LANCHE)).toMatchObject([
      { codigo: "R5" },
    ]);
  });

  it("seletor do sabado oferece lanches e bloqueia o ja usado", () => {
    const opcoes = opcoesDoCampo(
      SAB,
      "itemPrincipal",
      semanaValida(),
      ITENS,
      undefined,
      CAL_LANCHE,
    );
    expect(opcoes.every((o) => o.item.categoria === "LANCHE")).toBe(true);
    expect(opcoes.find((o) => o.item.nome === "Empadinha")).toMatchObject({ desabilitado: true });
  });

  it("gerarSemana preenche o sabado de reposicao com 4 lanches diferentes", () => {
    for (let semente = 0; semente < 300; semente++) {
      const semana = gerarSemana(SEG, CAL_LANCHE, ITENS, semente);
      expect(semana).toHaveLength(6);
      expect(validarSemana(semana, CAL_LANCHE)).toEqual([]);
    }
  });
});

describe("v2: itens dinamicos", () => {
  const extras: ItemCardapio[] = [
    { id: "n1", nome: "Iogurte", categoria: "BEBIDA", compativelComLanche: false },
    { id: "n2", nome: "Misto quente", categoria: "LANCHE", compativelComLanche: true },
  ];
  const itens = [...ITENS, ...extras];

  it("R5 usa o campo compativelComLanche, nao o nome", () => {
    const iogurte: EntregaPlano = {
      data: SEG,
      itemPrincipal: item("Pão com carne"),
      bebida: extras[0],
    };
    expect(validarDia(iogurte, SEM_FERIADOS)).toMatchObject([{ codigo: "R5", campo: "bebida" }]);
    const vitaminaLiberada: EntregaPlano = {
      data: SEG,
      itemPrincipal: item("Pão com carne"),
      bebida: { ...item("Vitamina"), compativelComLanche: true },
    };
    expect(validarDia(vitaminaLiberada, SEM_FERIADOS)).toEqual([]);
    const opcoes = opcoesDoCampo(SEG, "bebida", [], itens);
    expect(opcoes.find((o) => o.item.id === "n1")).toMatchObject({
      desabilitado: true,
      motivo: "Não pode acompanhar lanche",
    });
  });

  it("quinto lanche entra no gerador e nas opcoes", () => {
    const usados = new Set<string>();
    for (let semente = 0; semente < 300; semente++) {
      const semana = gerarSemana(SEG, SEM_FERIADOS, itens, semente);
      expect(validarSemana(semana, SEM_FERIADOS)).toEqual([]);
      for (const e of semana) if (e.itemPrincipal) usados.add(e.itemPrincipal.id);
      expect(semana.some((e) => e.bebida?.id === "n1" && tipoDoDia(e.data) === "LANCHE")).toBe(
        false,
      );
    }
    expect(usados.has("n2")).toBe(true);
    expect(usados.has("n1")).toBe(false);
  });

  it("aviso quando ha menos de 3 lanches ativos", () => {
    expect(avisoCatalogo(ITENS)).toBeNull();
    const doisAtivos = ITENS.map((i) =>
      i.categoria === "LANCHE" && i.nome.startsWith("Pão com") && i.nome !== "Pão com carne"
        ? { ...i, ativo: false }
        : i,
    );
    expect(avisoCatalogo(doisAtivos)).toBe(AVISO_POUCOS_LANCHES);
    expect(AVISO_POUCOS_LANCHES).toBe(
      "São necessários ao menos 3 lanches ativos para montar uma semana completa.",
    );
    expect(() => gerarSemana(SEG, SEM_FERIADOS, doisAtivos, 1)).toThrow(GeracaoImpossivel);
  });
});
