// Ocorrencias da equipe e avaliacoes dos alunos. Modulo puro.
import { somarDias, type DataISO } from "./datas";
import { ehLetivo, type Calendario } from "./menu-rules";

export const TIPOS_OCORRENCIA = {
  QUALIDADE: "Qualidade do produto",
  QUANTIDADE: "Quantidade",
  ATRASO: "Atraso",
  REACAO_ALERGICA: "Reação alérgica",
  EMBALAGEM: "Embalagem",
  OUTRO: "Outro",
} as const;
export type TipoOcorrencia = keyof typeof TIPOS_OCORRENCIA;

export const GRAVIDADES = { BAIXA: "Baixa", MEDIA: "Média", ALTA: "Alta" } as const;
export type Gravidade = keyof typeof GRAVIDADES;

export const STATUS_OCORRENCIA = {
  ABERTA: "Aberta",
  EM_ANALISE: "Em análise",
  RESOLVIDA: "Resolvida",
} as const;
export type StatusOcorrencia = keyof typeof STATUS_OCORRENCIA;

/** Chips da avaliacao dos alunos. */
export const ASPECTOS = ["Sabor", "Temperatura", "Quantidade", "Aparência", "Bebida"] as const;
export type Aspecto = (typeof ASPECTOS)[number];

export const ROTULOS_NOTA = ["Ruim", "Regular", "Bom", "Muito bom", "Ótimo"] as const;

/**
 * Dia cujo lanche os alunos avaliam: hoje, se ha entrega registrada hoje; senao o ultimo
 * dia letivo com entrega, olhando no maximo os 3 ultimos dias letivos. null = nada a avaliar.
 */
export function diaParaAvaliar(
  hoje: DataISO,
  calendario: Calendario,
  comEntrega: ReadonlySet<DataISO>,
): DataISO | null {
  if (comEntrega.has(hoje)) return hoje;
  let vistos = 0;
  for (let d = somarDias(hoje, -1); vistos < 3; d = somarDias(d, -1)) {
    if (!ehLetivo(d, calendario)) {
      // Limite de seguranca: ferias longas nao travam o laco.
      if (d < somarDias(hoje, -60)) return null;
      continue;
    }
    vistos += 1;
    if (comEntrega.has(d)) return d;
  }
  return null;
}

export interface OcorrenciaResumo {
  origem: "EQUIPE" | "ALUNO";
  status: StatusOcorrencia;
  nota: number | null;
  item: string | null;
  oculta: boolean;
}

/**
 * Os 4 numeros do topo da aba: ocorrencias abertas (da equipe), nota media dos alunos,
 * total de avaliacoes e item com pior nota media. Avaliacoes ocultas nao entram.
 */
export function resumoOcorrencias(lista: readonly OcorrenciaResumo[]) {
  const abertas = lista.filter((o) => o.origem === "EQUIPE" && o.status !== "RESOLVIDA").length;
  const avaliacoes = lista.filter((o) => o.origem === "ALUNO" && !o.oculta && o.nota !== null);
  const media = avaliacoes.length
    ? Math.round((avaliacoes.reduce((s, o) => s + o.nota!, 0) / avaliacoes.length) * 10) / 10
    : null;
  const porItem = notaMediaPorItem(avaliacoes);
  return {
    abertas,
    notaMedia: media,
    avaliacoes: avaliacoes.length,
    piorItem: porItem[0] ?? null,
  };
}

/** Nota media por item, do pior para o melhor (empate: menos avaliacoes primeiro). */
export function notaMediaPorItem(lista: readonly OcorrenciaResumo[]) {
  const mapa = new Map<string, { soma: number; total: number }>();
  for (const o of lista) {
    if (o.origem !== "ALUNO" || o.oculta || o.nota === null || !o.item) continue;
    const atual = mapa.get(o.item) ?? { soma: 0, total: 0 };
    atual.soma += o.nota;
    atual.total += 1;
    mapa.set(o.item, atual);
  }
  return [...mapa.entries()]
    .map(([item, { soma, total }]) => ({
      item,
      media: Math.round((soma / total) * 10) / 10,
      total,
    }))
    .sort(
      (a, b) => a.media - b.media || a.total - b.total || a.item.localeCompare(b.item, "pt-BR"),
    );
}

/** Contagem de cada chip marcado (pontos mais citados), do mais citado ao menos. */
export function contarAspectos(listas: ReadonlyArray<readonly string[]>) {
  const contagem = new Map<string, number>();
  for (const lista of listas) for (const a of lista) contagem.set(a, (contagem.get(a) ?? 0) + 1);
  return [...contagem.entries()]
    .map(([aspecto, total]) => ({ aspecto, total }))
    .sort((a, b) => b.total - a.total || a.aspecto.localeCompare(b.aspecto, "pt-BR"));
}

/** Distribuicao das notas de 1 a 5 (indice 0 = nota 1). */
export function distribuicaoNotas(notas: readonly number[]): number[] {
  const d = [0, 0, 0, 0, 0];
  for (const n of notas) if (n >= 1 && n <= 5) d[n - 1] += 1;
  return d;
}

/** Le a lista de chips gravada em JSON; ignora o que nao for chip conhecido. */
export function lerAspectos(json: string | null): Aspecto[] {
  if (!json) return [];
  try {
    const v: unknown = JSON.parse(json);
    return Array.isArray(v)
      ? v.filter((a): a is Aspecto => (ASPECTOS as readonly string[]).includes(a))
      : [];
  } catch {
    return [];
  }
}
