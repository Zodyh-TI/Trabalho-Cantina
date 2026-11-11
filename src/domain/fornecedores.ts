// Regras puras de fornecedores: dinheiro em centavos e resumo de um periodo.
// Roda no cliente (formulario) e no servidor (tela e relatorio em PDF).
import { somarDias, type DataISO } from "./datas";

/** "R$ 1.234,56". Espaco comum (nao o fino do Intl), para caber em qualquer fonte. */
export function formatarMoeda(centavos: number): string {
  const sinal = centavos < 0 ? "-" : "";
  const abs = Math.abs(Math.round(centavos));
  const reais = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sinal}R$ ${reais},${String(abs % 100).padStart(2, "0")}`;
}

/**
 * Le um preco digitado ("12,50", "12.50", "R$ 1.234,5", "3") e devolve centavos.
 * null quando o texto nao e um valor positivo valido.
 */
export function lerPreco(texto: string): number | null {
  let s = texto.replace(/R\$|\s/g, "");
  if (!s) return null;
  // Com virgula, ponto e separador de milhar; sem virgula, ponto e decimal.
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const centavos = Math.round(Number(s) * 100);
  return centavos > 0 ? centavos : null;
}

export interface CompraResumo {
  data: DataISO;
  fornecedor: string;
  item: string;
  quantidade: number;
  precoUnitarioCentavos: number;
}

export interface LinhaResumo {
  nome: string;
  lancamentos: number;
  quantidade: number;
  totalCentavos: number;
}

export interface ResumoPeriodo {
  inicio: DataISO;
  fim: DataISO;
  totalCentavos: number;
  quantidade: number;
  lancamentos: number;
  /** Um ponto por dia do periodo, inclusive os dias sem compra (total 0). */
  porDia: Array<{ data: DataISO; totalCentavos: number; quantidade: number }>;
  porFornecedor: LinhaResumo[];
  /** precoMedioCentavos = total / quantidade do item no periodo. */
  porItem: Array<LinhaResumo & { precoMedioCentavos: number }>;
}

export function totalDaCompra(c: Pick<CompraResumo, "quantidade" | "precoUnitarioCentavos">) {
  return c.quantidade * c.precoUnitarioCentavos;
}

function agrupar(compras: CompraResumo[], chave: (c: CompraResumo) => string): LinhaResumo[] {
  const mapa = new Map<string, LinhaResumo>();
  for (const c of compras) {
    const nome = chave(c);
    const linha = mapa.get(nome) ?? { nome, lancamentos: 0, quantidade: 0, totalCentavos: 0 };
    linha.lancamentos += 1;
    linha.quantidade += c.quantidade;
    linha.totalCentavos += totalDaCompra(c);
    mapa.set(nome, linha);
  }
  return [...mapa.values()].sort(
    (a, b) => b.totalCentavos - a.totalCentavos || a.nome.localeCompare(b.nome, "pt-BR"),
  );
}

/** Resume as compras entre inicio e fim (inclusive). Compras fora do periodo sao ignoradas. */
export function resumirPeriodo(
  compras: CompraResumo[],
  inicio: DataISO,
  fim: DataISO,
): ResumoPeriodo {
  const doPeriodo = compras.filter((c) => c.data >= inicio && c.data <= fim);
  const porDia: ResumoPeriodo["porDia"] = [];
  for (let d = inicio; d <= fim; d = somarDias(d, 1)) {
    const doDia = doPeriodo.filter((c) => c.data === d);
    porDia.push({
      data: d,
      totalCentavos: doDia.reduce((s, c) => s + totalDaCompra(c), 0),
      quantidade: doDia.reduce((s, c) => s + c.quantidade, 0),
    });
  }
  return {
    inicio,
    fim,
    totalCentavos: doPeriodo.reduce((s, c) => s + totalDaCompra(c), 0),
    quantidade: doPeriodo.reduce((s, c) => s + c.quantidade, 0),
    lancamentos: doPeriodo.length,
    porDia,
    porFornecedor: agrupar(doPeriodo, (c) => c.fornecedor),
    porItem: agrupar(doPeriodo, (c) => c.item).map((l) => ({
      ...l,
      precoMedioCentavos: l.quantidade ? Math.round(l.totalCentavos / l.quantidade) : 0,
    })),
  };
}

/** Os ultimos 7 dias corridos terminando em `hoje` (inclusive). */
export function ultimos7Dias(hoje: DataISO): { inicio: DataISO; fim: DataISO } {
  return { inicio: somarDias(hoje, -6), fim: hoje };
}
