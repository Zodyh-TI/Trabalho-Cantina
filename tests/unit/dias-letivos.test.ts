import { describe, expect, it } from "vitest";
import { somarDias, diaDaSemana, type DataISO } from "@/domain/datas";
import {
  contarDiasLetivos,
  ehDiaLetivo,
  listarDiasLetivos,
  textoDiasLetivos,
  textoFaltaMeta,
} from "@/domain/dias-letivos";
import type { Calendario } from "@/domain/menu-rules";

/**
 * Ano letivo de exemplo com exatamente 197 dias letivos: comeca numa segunda e termina
 * no 197o dia util, sem nenhum registro no calendario.
 */
const INICIO = "2026-02-02";
function fimCom(diasUteis: number): DataISO {
  let d = INICIO;
  let contados = 0;
  for (;;) {
    if (diaDaSemana(d) !== 0 && diaDaSemana(d) !== 6) contados += 1;
    if (contados === diasUteis) return d;
    d = somarDias(d, 1);
  }
}
const ANO = { inicio: INICIO, fim: fimCom(197) };

/** Um sabado e uma quarta dentro do ano. */
const SABADO = "2026-03-07";
const QUARTA = "2026-03-11";

describe("contarDiasLetivos", () => {
  it("conta os dias uteis do ano letivo", () => {
    expect(diaDaSemana(SABADO)).toBe(6);
    expect(diaDaSemana(QUARTA)).toBe(3);
    expect(contarDiasLetivos(ANO, {})).toBe(197);
  });

  it("197 mais um sabado de reposicao resulta em 198", () => {
    expect(contarDiasLetivos(ANO, { [SABADO]: "LANCHE" })).toBe(198);
    expect(contarDiasLetivos(ANO, { [SABADO]: "BISCOITO" })).toBe(198);
  });

  it("desfazer a reposicao volta a 197", () => {
    const comReposicao: Calendario = { [SABADO]: "LANCHE" };
    expect(contarDiasLetivos(ANO, comReposicao)).toBe(198);
    const desfeito: Calendario = {};
    expect(contarDiasLetivos(ANO, desfeito)).toBe(197);
  });

  it("um feriado nao previsto numa quarta reduz em 1", () => {
    expect(contarDiasLetivos(ANO, { [QUARTA]: false })).toBe(196);
  });

  it("sabado sem reposicao nao conta, mesmo com registro letivo comum", () => {
    expect(contarDiasLetivos(ANO, { [SABADO]: true })).toBe(197);
    expect(ehDiaLetivo(SABADO, {})).toBe(false);
  });

  it("dia fora do ano letivo nao conta", () => {
    const depois = somarDias(ANO.fim, 1);
    const sabadoDepois = somarDias(ANO.fim, 8 - diaDaSemana(ANO.fim) - 2);
    expect(contarDiasLetivos(ANO, { [sabadoDepois]: "LANCHE" })).toBe(197);
    expect(listarDiasLetivos(ANO, {})).not.toContain(depois);
    expect(contarDiasLetivos(ANO, { [somarDias(INICIO, -2)]: "LANCHE" })).toBe(197);
  });

  it("reposicao conta em qualquer dia da semana, inclusive domingo", () => {
    expect(ehDiaLetivo(somarDias(SABADO, 1), { [somarDias(SABADO, 1)]: "BISCOITO" })).toBe(true);
  });
});

describe("textos do contador", () => {
  it("mostra o total e quanto falta para a meta", () => {
    expect(textoDiasLetivos(198, 200)).toBe("198 de 200 dias letivos");
    expect(textoFaltaMeta(198, 200)).toBe("Faltam 2 dias para a meta de 200.");
    expect(textoFaltaMeta(199, 200)).toBe("Falta 1 dia para a meta de 200.");
  });

  it("o aviso some ao atingir a meta", () => {
    expect(textoFaltaMeta(200, 200)).toBeNull();
    expect(textoFaltaMeta(201, 200)).toBeNull();
  });
});
