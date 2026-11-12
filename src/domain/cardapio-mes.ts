// Programacao mensal do cardapio. Modulo puro.
// A Semana 1 e a primeira semana (segunda a domingo) que contem um dia letivo do mes; as
// seguintes vao ate a ultima semana com dia letivo do mes. Dias do mes vizinho aparecem
// somente leitura, mas contam para a regra R4 da semana deles.
import {
  diaDaSemana,
  diasDoMes,
  formatarDiaMes,
  inicioDaSemana,
  nomeDoDia,
  somarDias,
  type DataISO,
} from "./datas";
import {
  GeracaoImpossivel,
  OPCOES_PADRAO,
  criarAleatorio,
  diasDaSemanaLetiva,
  ehLetivo,
  tipoDoDia,
  validarSemana,
  type Calendario,
  type Categoria,
  type EntregaPlano,
  type ItemCardapio,
  type OpcoesRegras,
  type Violacao,
} from "./menu-rules";

export interface SemanaDoMes {
  numero: number;
  segunda: DataISO;
  /** Segunda a sexta (e sabado de reposicao), inclusive dias do mes vizinho. */
  dias: DataISO[];
  rotulo: string;
}

export function doMes(data: DataISO, ano: number, mes: number): boolean {
  return data.slice(0, 7) === `${ano}-${String(mes).padStart(2, "0")}`;
}

/** "Semana 2 · 10/11 a 14/11" */
export function rotuloSemanaDoMes(numero: number, dias: readonly DataISO[]): string {
  return `Semana ${numero} · ${formatarDiaMes(dias[0])} a ${formatarDiaMes(dias[dias.length - 1])}`;
}

export function semanasDoMes(ano: number, mes: number, calendario: Calendario): SemanaDoMes[] {
  const letivosDoMes = diasDoMes(ano, mes).filter((d) => ehLetivo(d, calendario));
  if (letivosDoMes.length === 0) return [];
  const primeira = inicioDaSemana(letivosDoMes[0]);
  const ultima = inicioDaSemana(letivosDoMes[letivosDoMes.length - 1]);
  const semanas: SemanaDoMes[] = [];
  for (let s = primeira, n = 1; s <= ultima; s = somarDias(s, 7), n++) {
    const dias = diasDaSemanaLetiva(s, calendario);
    semanas.push({ numero: n, segunda: s, dias, rotulo: rotuloSemanaDoMes(n, dias) });
  }
  return semanas;
}

/** Dia editavel na visao do mes: letivo, do proprio mes e nao entregue. */
export function diaEditavel(
  data: DataISO,
  ano: number,
  mes: number,
  calendario: Calendario,
  entregues: ReadonlySet<DataISO>,
): boolean {
  return doMes(data, ano, mes) && ehLetivo(data, calendario) && !entregues.has(data);
}

/**
 * Validacao por semana: chave = numero da semana. Usa todos os dias da semana (R4), mas
 * dia vazio do mes vizinho nao e pendencia deste mes.
 */
export function validarMes(
  plano: readonly EntregaPlano[],
  semanas: readonly SemanaDoMes[],
  ano: number,
  mes: number,
  calendario: Calendario,
  opcoes: OpcoesRegras = OPCOES_PADRAO,
): Map<number, Violacao[]> {
  const porData = new Map(plano.map((p) => [p.data, p]));
  const resultado = new Map<number, Violacao[]>();
  for (const semana of semanas) {
    const daSemana = semana.dias
      .map((d) => porData.get(d))
      .filter((p): p is EntregaPlano => p !== undefined);
    const violacoes = validarSemana(daSemana, calendario, opcoes).filter(
      (v) => !v.pendente || doMes(v.data, ano, mes),
    );
    // Semana ainda sem nenhuma entrega: cada dia letivo do mes e uma pendencia.
    for (const d of semana.dias) {
      if (doMes(d, ano, mes) && ehLetivo(d, calendario) && !porData.has(d)) {
        if (!violacoes.some((v) => v.data === d && v.pendente)) {
          violacoes.push({
            codigo: "R1",
            data: d,
            pendente: true,
            mensagem: `Falta a entrega de ${nomeDoDia(d)} (${formatarDiaMes(d)}).`,
          });
        }
      }
    }
    resultado.set(
      semana.numero,
      violacoes.sort((x, y) => x.data.localeCompare(y.data)),
    );
  }
  return resultado;
}

/** "Semana 3 · 1 problema" (pendencias de preenchimento nao contam como problema). */
export function rotuloComProblemas(semana: SemanaDoMes, violacoes: readonly Violacao[]): string {
  const problemas = violacoes.filter((v) => !v.pendente).length;
  if (problemas === 0) return semana.rotulo;
  return `Semana ${semana.numero} · ${problemas} ${problemas === 1 ? "problema" : "problemas"}`;
}

function embaralhar<T>(lista: readonly T[], aleatorio: () => number): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

/** Ordena candidatos: primeiro os que nao estao em `evitar`, cada grupo embaralhado. */
function preferir(
  lista: readonly ItemCardapio[],
  evitar: ReadonlySet<string>,
  aleatorio: () => number,
): ItemCardapio[] {
  const novos = lista.filter((i) => !evitar.has(i.id));
  const repetidos = lista.filter((i) => evitar.has(i.id));
  return [...embaralhar(novos, aleatorio), ...embaralhar(repetidos, aleatorio)];
}

const TENTATIVAS = 24;

/**
 * Completa os dias vazios de uma semana mantendo os dias fixos (ja preenchidos, de outro
 * mes ou entregues). Evita repetir itens de `evitar` (a semana anterior) quando possivel.
 * Numero fixo de tentativas: nunca entra em loop.
 */
export function completarSemana(
  semana: DataISO,
  calendario: Calendario,
  itens: readonly ItemCardapio[],
  fixos: readonly EntregaPlano[],
  vazios: readonly DataISO[],
  semente: number,
  opcoes: OpcoesRegras = OPCOES_PADRAO,
  evitar: ReadonlySet<string> = new Set(),
): EntregaPlano[] {
  const ativos = itens.filter((i) => i.ativo !== false);
  const doTipo = (c: Categoria) => ativos.filter((i) => i.categoria === c);
  const daSemana = diasDaSemanaLetiva(semana, calendario);
  const fixosDaSemana = fixos.filter((f) => daSemana.includes(f.data));
  const aleatorio = criarAleatorio(semente);
  let ultimaViolacao = "Não foi possível montar a semana.";

  for (let t = 0; t < TENTATIVAS; t++) {
    const usados = new Set(fixosDaSemana.flatMap((f) => [f.itemPrincipal?.id, f.bebida?.id]));
    const plano: EntregaPlano[] = [];
    const pegar = (lista: ItemCardapio[], ok: (i: ItemCardapio) => boolean) => {
      const livre = lista.find((i) => ok(i) && !usados.has(i.id)) ?? lista.find(ok) ?? null;
      if (livre) usados.add(livre.id);
      return livre;
    };
    const lanches = preferir(doTipo("LANCHE"), evitar, aleatorio);
    const biscoitos = preferir(doTipo("BISCOITO"), evitar, aleatorio);
    const bebidas = preferir(doTipo("BEBIDA"), evitar, aleatorio);
    // Dias de lanche primeiro: eles tem a restricao mais forte (R4 e R5).
    const ordem = [...vazios].sort((a, b) => {
      const pa = tipoDoDia(a, calendario) === "LANCHE" ? 0 : 1;
      const pb = tipoDoDia(b, calendario) === "LANCHE" ? 0 : 1;
      return pa - pb || a.localeCompare(b);
    });
    for (const data of ordem) {
      const tipo = tipoDoDia(data, calendario);
      if (tipo === "LANCHE") {
        const principal = lanches.find((l) => !usados.has(l.id)) ?? null;
        if (principal) usados.add(principal.id);
        const bebida = pegar(bebidas, (b) => b.compativelComLanche);
        plano.push({ data, itemPrincipal: principal, bebida });
      } else {
        const principal = pegar(biscoitos, () => true);
        // Biscoito: prefere bebidas que nao acompanham lanche, guardando as compativeis.
        const bebida = pegar(bebidas, (b) => !b.compativelComLanche) ?? pegar(bebidas, () => true);
        plano.push({ data, itemPrincipal: principal, bebida });
      }
    }
    // Pendencias de dias que nao sao nossos (mes vizinho, ainda vazio) nao impedem.
    const violacoes = validarSemana([...fixosDaSemana, ...plano], calendario, opcoes).filter(
      (v) => !v.pendente || vazios.includes(v.data),
    );
    if (violacoes.length === 0) return plano.sort((a, b) => a.data.localeCompare(b.data));
    ultimaViolacao = violacoes[0].mensagem;
  }
  throw new GeracaoImpossivel(ultimaViolacao);
}

/**
 * Preenche todos os dias vazios e editaveis do mes com uma semana valida por semana,
 * variando os lanches entre semanas sempre que possivel. Dias ja preenchidos ficam.
 */
export function gerarMes(
  ano: number,
  mes: number,
  calendario: Calendario,
  itens: readonly ItemCardapio[],
  existentes: readonly EntregaPlano[],
  entregues: ReadonlySet<DataISO>,
  semente: number = Math.floor(Math.random() * 2 ** 32),
  opcoes: OpcoesRegras = OPCOES_PADRAO,
): EntregaPlano[] {
  const porData = new Map(existentes.map((e) => [e.data, e]));
  const resultado = new Map(porData);
  let evitar = new Set<string>();
  for (const [i, semana] of semanasDoMes(ano, mes, calendario).entries()) {
    const fixos = semana.dias
      .map((d) => porData.get(d))
      .filter((e): e is EntregaPlano => !!e && !!e.itemPrincipal && !!e.bebida);
    const vazios = semana.dias.filter(
      (d) => diaEditavel(d, ano, mes, calendario, entregues) && !fixos.some((f) => f.data === d),
    );
    if (vazios.length > 0) {
      const novos = completarSemana(
        semana.segunda,
        calendario,
        itens,
        fixos,
        vazios,
        semente + i,
        opcoes,
        evitar,
      );
      for (const n of novos) resultado.set(n.data, n);
    }
    evitar = new Set(
      semana.dias
        .map((d) => resultado.get(d)?.itemPrincipal?.id)
        .filter((id): id is string => !!id),
    );
  }
  return [...resultado.values()].sort((a, b) => a.data.localeCompare(b.data));
}

/**
 * Copia a Semana 1 para as demais semanas: cada dia editavel recebe o item do mesmo dia da
 * semana na Semana 1 (quando o tipo do dia e o mesmo). A validacao mostra o que conflitar.
 */
export function copiarSemana1(
  plano: readonly EntregaPlano[],
  semanas: readonly SemanaDoMes[],
  ano: number,
  mes: number,
  calendario: Calendario,
  entregues: ReadonlySet<DataISO>,
): EntregaPlano[] {
  const porData = new Map(plano.map((p) => [p.data, p]));
  const primeira = semanas[0];
  if (!primeira) return [...plano];
  const modelo = new Map(
    primeira.dias
      .map((d) => porData.get(d))
      .filter((p): p is EntregaPlano => !!p)
      .map((p) => [diaDaSemana(p.data), p]),
  );
  for (const semana of semanas.slice(1)) {
    for (const data of semana.dias) {
      if (!diaEditavel(data, ano, mes, calendario, entregues)) continue;
      const origem = modelo.get(diaDaSemana(data));
      if (!origem || tipoDoDia(origem.data, calendario) !== tipoDoDia(data, calendario)) continue;
      porData.set(data, { data, itemPrincipal: origem.itemPrincipal, bebida: origem.bebida });
    }
  }
  return [...porData.values()].sort((a, b) => a.data.localeCompare(b.data));
}

/** Remove do plano os dias editaveis do mes (os entregues e os do mes vizinho ficam). */
export function limparMes(
  plano: readonly EntregaPlano[],
  ano: number,
  mes: number,
  calendario: Calendario,
  entregues: ReadonlySet<DataISO>,
): EntregaPlano[] {
  return plano.filter((p) => !diaEditavel(p.data, ano, mes, calendario, entregues));
}

export interface ImpactoEstoque {
  porCategoria: Record<Categoria, number>;
  /** Primeiro item que nao e suficiente e a semana a partir da qual falta. */
  faltas: Array<{ itemId: string; nome: string; semana: number }>;
  texto: string;
}

const NOME_PLURAL: Record<Categoria, [string, string]> = {
  LANCHE: ["lanche", "lanches"],
  BEBIDA: ["bebida", "bebidas"],
  BISCOITO: ["biscoito", "biscoitos"],
};

/**
 * Consumo do mes por categoria e itens cujo saldo acaba antes do fim do mes.
 * "Este mês consome 6.300 bebidas. Suco de laranja não é suficiente a partir da Semana 3."
 */
export function impactoNoEstoque(
  plano: readonly EntregaPlano[],
  semanas: readonly SemanaDoMes[],
  ano: number,
  mes: number,
  quantidadePorDia: number,
  saldos: ReadonlyMap<string, number>,
): ImpactoEstoque {
  const porCategoria: Record<Categoria, number> = { LANCHE: 0, BEBIDA: 0, BISCOITO: 0 };
  const acumulado = new Map<string, number>();
  const faltas: ImpactoEstoque["faltas"] = [];
  const porData = new Map(plano.map((p) => [p.data, p]));
  for (const semana of semanas) {
    for (const data of semana.dias) {
      const p = porData.get(data);
      if (!p || !doMes(data, ano, mes)) continue;
      for (const item of [p.itemPrincipal, p.bebida]) {
        if (!item) continue;
        porCategoria[item.categoria] += quantidadePorDia;
        const total = (acumulado.get(item.id) ?? 0) + quantidadePorDia;
        acumulado.set(item.id, total);
        if (total > (saldos.get(item.id) ?? 0) && !faltas.some((f) => f.itemId === item.id)) {
          faltas.push({ itemId: item.id, nome: item.nome, semana: semana.numero });
        }
      }
    }
  }
  const fmt = new Intl.NumberFormat("pt-BR");
  const partes = (["LANCHE", "BISCOITO", "BEBIDA"] as const)
    .filter((c) => porCategoria[c] > 0)
    .map((c) => `${fmt.format(porCategoria[c])} ${NOME_PLURAL[c][porCategoria[c] === 1 ? 0 : 1]}`);
  let texto = partes.length
    ? `Este mês consome ${partes.join(", ").replace(/, ([^,]*)$/, " e $1")}.`
    : "Este mês ainda não tem cardápio.";
  if (faltas.length > 0) {
    const f = faltas[0];
    texto += ` ${f.nome} não é suficiente a partir da Semana ${f.semana}.`;
    if (faltas.length > 1) texto += ` Outros ${faltas.length - 1} itens também faltam.`;
  }
  return { porCategoria, faltas, texto };
}
