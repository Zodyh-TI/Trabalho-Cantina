// Regras do cardapio semanal (R1 a R7). Modulo puro: roda no cliente e no servidor.

import {
  chaveSemana,
  diaDaSemana,
  diasUteisDaSemana,
  ehFimDeSemana,
  formatarDiaMes,
  inicioDaSemana,
  somarDias,
  nomeDoDia,
  type DataISO,
} from "./datas";

export type Categoria = "LANCHE" | "BEBIDA" | "BISCOITO";

export interface ItemCardapio {
  id: string;
  nome: string;
  categoria: Categoria;
  compativelComLanche: boolean;
  ativo?: boolean;
}

export interface EntregaPlano {
  data: DataISO;
  itemPrincipal: ItemCardapio | null;
  bebida: ItemCardapio | null;
}

/** O que um sabado de reposicao recebe. */
export type TipoReposicao = "LANCHE" | "BISCOITO";

/**
 * Datas com registro no calendario letivo. Ausencia de registro = dia util letivo.
 * true/false marca dia util letivo ou nao; "LANCHE"/"BISCOITO" marca um sabado (ou outro
 * dia) letivo de reposicao e o tipo de entrega que ele tem.
 */
export type Calendario = Readonly<Record<DataISO, boolean | TipoReposicao>>;

export type CodigoRegra = "R1" | "R2" | "R3" | "R4" | "R5" | "R6" | "R7";

export type Campo = "itemPrincipal" | "bebida";

export interface Violacao {
  codigo: CodigoRegra;
  data: DataISO;
  mensagem: string;
  campo?: Campo;
  /** Dia letivo ainda sem item escolhido. A interface mostra como pendencia, nao como erro. */
  pendente?: boolean;
}

export interface OpcoesRegras {
  permitirRepetirBiscoito: boolean;
  permitirRepetirBebida: boolean;
}

export const OPCOES_PADRAO: OpcoesRegras = {
  permitirRepetirBiscoito: true,
  permitirRepetirBebida: true,
};

export type TipoDia = "LANCHE" | "BISCOITO";

/**
 * Segunda, quarta e sexta levam lanche; terca e quinta, biscoito. Fim de semana nao tem
 * tipo, exceto um dia de reposicao, que tem o tipo escolhido pelo admin.
 */
export function tipoDoDia(data: DataISO, calendario?: Calendario): TipoDia | null {
  const registro = calendario?.[data];
  if (typeof registro === "string") return registro;
  const d = diaDaSemana(data);
  if (d === 1 || d === 3 || d === 5) return "LANCHE";
  if (d === 2 || d === 4) return "BISCOITO";
  return null;
}

export function ehLetivo(data: DataISO, calendario: Calendario): boolean {
  const registro = calendario[data];
  if (typeof registro === "string") return true;
  if (ehFimDeSemana(data)) return false;
  return registro ?? true;
}

/** Segunda a sexta da semana ISO, mais o sabado quando ele e dia de reposicao. */
export function diasDaSemanaLetiva(data: DataISO, calendario: Calendario): DataISO[] {
  const uteis = diasUteisDaSemana(data);
  const sabado = somarDias(uteis[0], 5);
  return typeof calendario[sabado] === "string" ? [...uteis, sabado] : uteis;
}

/** A regra R4 precisa de pelo menos 3 lanches ativos para fechar uma semana completa. */
export const MIN_LANCHES_ATIVOS = 3;
export const AVISO_POUCOS_LANCHES =
  "São necessários ao menos 3 lanches ativos para montar uma semana completa.";

/** Aviso quando o catalogo nao fecha uma semana completa (menos de 3 lanches ativos). */
export function avisoCatalogo(itens: readonly ItemCardapio[]): string | null {
  const lanches = itens.filter((i) => i.ativo !== false && i.categoria === "LANCHE").length;
  return lanches < MIN_LANCHES_ATIVOS ? AVISO_POUCOS_LANCHES : null;
}

const NOME_CATEGORIA: Record<Categoria, string> = {
  LANCHE: "lanche",
  BEBIDA: "bebida",
  BISCOITO: "biscoito",
};

function naData(data: DataISO): string {
  const nome = nomeDoDia(data);
  const artigo = nome === "sábado" || nome === "domingo" ? "no" : "na";
  return `${artigo} ${nome} (${formatarDiaMes(data)})`;
}

function rotuloDia(data: DataISO): string {
  const nome = nomeDoDia(data);
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} (${formatarDiaMes(data)})`;
}

function itemAtivo(item: ItemCardapio): boolean {
  return item.ativo !== false;
}

/** Valida um dia isolado: R1 (letivo e completo), R2, R3 e R5. */
export function validarDia(entrega: EntregaPlano, calendario: Calendario): Violacao[] {
  const { data, itemPrincipal, bebida } = entrega;
  const violacoes: Violacao[] = [];
  const tipo = tipoDoDia(data, calendario);

  if (tipo === null || !ehLetivo(data, calendario)) {
    violacoes.push({
      codigo: "R1",
      data,
      mensagem: `${rotuloDia(data)} não é dia letivo. Não há entrega nesse dia.`,
    });
    return violacoes;
  }

  const regraTipo: CodigoRegra = tipo === "LANCHE" ? "R2" : "R3";
  const esperado: Categoria = tipo;

  if (!itemPrincipal) {
    violacoes.push({
      codigo: "R1",
      data,
      campo: "itemPrincipal",
      pendente: true,
      mensagem: `Escolha o ${NOME_CATEGORIA[esperado]} de ${nomeDoDia(data)} (${formatarDiaMes(data)}).`,
    });
  } else if (itemPrincipal.categoria !== esperado) {
    violacoes.push({
      codigo: regraTipo,
      data,
      campo: "itemPrincipal",
      mensagem: `${rotuloDia(data)} leva ${NOME_CATEGORIA[esperado]}, não ${NOME_CATEGORIA[itemPrincipal.categoria]}.`,
    });
  }

  if (!bebida) {
    violacoes.push({
      codigo: "R1",
      data,
      campo: "bebida",
      pendente: true,
      mensagem: `Escolha a bebida de ${nomeDoDia(data)} (${formatarDiaMes(data)}).`,
    });
  } else if (bebida.categoria !== "BEBIDA") {
    violacoes.push({
      codigo: regraTipo,
      data,
      campo: "bebida",
      mensagem: `${bebida.nome} não é bebida.`,
    });
  } else if (
    !bebida.compativelComLanche &&
    (tipo === "LANCHE" || itemPrincipal?.categoria === "LANCHE")
  ) {
    violacoes.push({
      codigo: "R5",
      data,
      campo: "bebida",
      mensagem: `${bebida.nome} não pode acompanhar lanche.`,
    });
  }

  return violacoes;
}

/**
 * Valida um conjunto de entregas. Para cada semana ISO presente, exige entrega em todo
 * dia letivo (R1), lanches distintos (R4) e uma entrega por data (R6).
 * Uma lista vazia significa que o plano pode ser gravado.
 */
export function validarSemana(
  entregas: readonly EntregaPlano[],
  calendario: Calendario,
  opcoes: OpcoesRegras = OPCOES_PADRAO,
): Violacao[] {
  const violacoes: Violacao[] = [];
  const porData = new Map<DataISO, EntregaPlano>();
  const semanas = new Set<DataISO>();

  for (const entrega of entregas) {
    if (porData.has(entrega.data)) {
      violacoes.push({
        codigo: "R6",
        data: entrega.data,
        mensagem: `Já existe uma entrega ${naData(entrega.data)}.`,
      });
      continue;
    }
    porData.set(entrega.data, entrega);
    semanas.add(inicioDaSemana(entrega.data));
    violacoes.push(...validarDia(entrega, calendario));
  }

  for (const segunda of semanas) {
    for (const dia of diasDaSemanaLetiva(segunda, calendario)) {
      if (ehLetivo(dia, calendario) && !porData.has(dia)) {
        violacoes.push({
          codigo: "R1",
          data: dia,
          pendente: true,
          mensagem: `Falta a entrega de ${nomeDoDia(dia)} (${formatarDiaMes(dia)}).`,
        });
      }
    }
  }

  violacoes.push(...repeticoes(porData, calendario, opcoes));

  return violacoes.sort((a, b) => a.data.localeCompare(b.data));
}

function repeticoes(
  porData: Map<DataISO, EntregaPlano>,
  calendario: Calendario,
  opcoes: OpcoesRegras,
): Violacao[] {
  const violacoes: Violacao[] = [];
  // chave: semana + item -> primeira data em que apareceu
  const vistos = new Map<string, DataISO>();
  const ordenadas = [...porData.values()]
    .filter((e) => tipoDoDia(e.data, calendario) !== null && ehLetivo(e.data, calendario))
    .sort((a, b) => a.data.localeCompare(b.data));

  for (const entrega of ordenadas) {
    const semana = chaveSemana(entrega.data);
    const { itemPrincipal, bebida } = entrega;

    if (itemPrincipal) {
      const chave = `${semana}|${itemPrincipal.id}`;
      const anterior = vistos.get(chave);
      const proibeRepetir =
        itemPrincipal.categoria === "LANCHE" ||
        (itemPrincipal.categoria === "BISCOITO" && !opcoes.permitirRepetirBiscoito);
      if (anterior && proibeRepetir) {
        const tipo = NOME_CATEGORIA[itemPrincipal.categoria];
        violacoes.push({
          codigo: "R4",
          data: entrega.data,
          campo: "itemPrincipal",
          mensagem: `${itemPrincipal.nome} já está ${naData(anterior)}. Escolha outro ${tipo}.`,
        });
      } else if (!anterior) {
        vistos.set(chave, entrega.data);
      }
    }

    if (bebida) {
      const chave = `${semana}|bebida|${bebida.id}`;
      const anterior = vistos.get(chave);
      if (anterior && !opcoes.permitirRepetirBebida) {
        violacoes.push({
          codigo: "R4",
          data: entrega.data,
          campo: "bebida",
          mensagem: `${bebida.nome} já está ${naData(anterior)}. Escolha outra bebida.`,
        });
      } else if (!anterior) {
        vistos.set(chave, entrega.data);
      }
    }
  }

  return violacoes;
}

export interface OpcaoSeletor {
  item: ItemCardapio;
  desabilitado: boolean;
  motivo?: string;
}

/**
 * Itens oferecidos no seletor de um campo, com os invalidos desabilitados e o motivo.
 * Itens inativos nao aparecem.
 */
export function opcoesDoCampo(
  data: DataISO,
  campo: Campo,
  plano: readonly EntregaPlano[],
  itens: readonly ItemCardapio[],
  opcoes: OpcoesRegras = OPCOES_PADRAO,
  calendario: Calendario = {},
): OpcaoSeletor[] {
  const tipo = tipoDoDia(data, calendario);
  if (tipo === null) return [];
  const categoria: Categoria = campo === "bebida" ? "BEBIDA" : tipo;
  const semana = chaveSemana(data);
  const outrosDias = plano.filter((e) => e.data !== data && chaveSemana(e.data) === semana);

  const usadoEm = (item: ItemCardapio): DataISO | undefined =>
    outrosDias.find((e) => (campo === "bebida" ? e.bebida : e.itemPrincipal)?.id === item.id)?.data;

  return itens
    .filter((item) => itemAtivo(item) && item.categoria === categoria)
    .map((item) => {
      if (campo === "bebida" && tipo === "LANCHE" && !item.compativelComLanche) {
        return { item, desabilitado: true, motivo: "Não pode acompanhar lanche" };
      }
      const usado = usadoEm(item);
      const bloqueiaRepeticao =
        categoria === "LANCHE" ||
        (categoria === "BISCOITO" && !opcoes.permitirRepetirBiscoito) ||
        (categoria === "BEBIDA" && !opcoes.permitirRepetirBebida);
      if (usado && bloqueiaRepeticao) {
        return { item, desabilitado: true, motivo: `Usado ${naData(usado)}` };
      }
      return { item, desabilitado: false };
    });
}

/** Gerador de numeros pseudoaleatorios com semente (mulberry32). */
export function criarAleatorio(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function embaralhar<T>(lista: readonly T[], aleatorio: () => number): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

export class GeracaoImpossivel extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "GeracaoImpossivel";
  }
}

/**
 * Sugere uma semana valida para a semana ISO que contem `semana`.
 * Lanches distintos, bebidas compativeis e repeticoes evitadas sempre que possivel.
 * O resultado sempre passa em validarSemana; se o catalogo nao permitir, lanca GeracaoImpossivel.
 */
export function gerarSemana(
  semana: DataISO,
  calendario: Calendario,
  itens: readonly ItemCardapio[],
  semente: number = Math.floor(Math.random() * 2 ** 32),
  opcoes: OpcoesRegras = OPCOES_PADRAO,
): EntregaPlano[] {
  const aleatorio = criarAleatorio(semente);
  const ativos = itens.filter(itemAtivo);
  const doTipo = (c: Categoria) => ativos.filter((i) => i.categoria === c);

  const dias = diasDaSemanaLetiva(semana, calendario).filter((d) => ehLetivo(d, calendario));
  const diasLanche = dias.filter((d) => tipoDoDia(d, calendario) === "LANCHE");
  const diasBiscoito = dias.filter((d) => tipoDoDia(d, calendario) === "BISCOITO");

  const lanches = embaralhar(doTipo("LANCHE"), aleatorio);
  if (lanches.length < diasLanche.length) {
    // Sem lanches suficientes a geracao para aqui (sem nova tentativa, sem loop). A interface
    // mostra AVISO_POUCOS_LANCHES a partir de avisoCatalogo().
    throw new GeracaoImpossivel(
      `São necessários ${diasLanche.length} lanches ativos diferentes e há ${lanches.length}.`,
    );
  }
  const biscoitos = embaralhar(doTipo("BISCOITO"), aleatorio);
  if (diasBiscoito.length > 0 && biscoitos.length === 0) {
    throw new GeracaoImpossivel("Não há biscoitos ativos no catálogo.");
  }
  const bebidas = embaralhar(doTipo("BEBIDA"), aleatorio);
  const compativeis = bebidas.filter((b) => b.compativelComLanche);
  if (diasLanche.length > 0 && compativeis.length === 0) {
    throw new GeracaoImpossivel("Não há bebidas ativas que possam acompanhar lanche.");
  }
  if (diasBiscoito.length > 0 && bebidas.length === 0) {
    throw new GeracaoImpossivel("Não há bebidas ativas no catálogo.");
  }

  const usadas = new Set<string>();
  const naoUsadas = (lista: ItemCardapio[]) => lista.filter((b) => !usadas.has(b.id));
  const plano = new Map<DataISO, EntregaPlano>();

  // Bebidas compativeis que sobram depois de reservar uma para cada dia de lanche.
  // So essas podem ir para os dias de biscoito sem forcar repeticao nos dias de lanche.
  let compativeisLivres = Math.max(0, compativeis.length - diasLanche.length);

  diasBiscoito.forEach((data, i) => {
    const livres = naoUsadas(compativeis).slice(0, compativeisLivres);
    const candidatas = embaralhar(
      [...naoUsadas(bebidas.filter((b) => !b.compativelComLanche)), ...livres],
      aleatorio,
    );
    const bebida = candidatas[0] ?? naoUsadas(bebidas)[0] ?? bebidas[i % bebidas.length];
    if (bebida.compativelComLanche) compativeisLivres = Math.max(0, compativeisLivres - 1);
    usadas.add(bebida.id);
    plano.set(data, { data, itemPrincipal: biscoitos[i % biscoitos.length], bebida });
  });

  diasLanche.forEach((data, i) => {
    const bebida = naoUsadas(compativeis)[0] ?? compativeis[i % compativeis.length];
    usadas.add(bebida.id);
    plano.set(data, { data, itemPrincipal: lanches[i], bebida });
  });

  const resultado = dias.map((d) => plano.get(d)!);
  const violacoes = validarSemana(resultado, calendario, opcoes);
  if (violacoes.length > 0) {
    throw new GeracaoImpossivel(violacoes[0].mensagem);
  }
  return resultado;
}
