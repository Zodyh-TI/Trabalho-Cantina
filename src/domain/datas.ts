// Datas de calendario no formato ISO "aaaa-mm-dd", sem hora e sem fuso.
// Toda aritmetica e feita em UTC para nao sofrer com horario de verao.

export type DataISO = string;

const PADRAO_DATA = /^\d{4}-\d{2}-\d{2}$/;
const MS_DIA = 86_400_000;

export const NOMES_DIA = [
  "domingo",
  "segunda",
  "terça",
  "quarta",
  "quinta",
  "sexta",
  "sábado",
] as const;

export const NOMES_DIA_CURTO = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"] as const;

export const NOMES_MES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

export function ehDataISO(valor: string): boolean {
  if (!PADRAO_DATA.test(valor)) return false;
  const d = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valor;
}

export function paraDate(data: DataISO): Date {
  if (!ehDataISO(data)) throw new Error(`Data invalida: ${data}`);
  return new Date(`${data}T00:00:00Z`);
}

export function deDate(d: Date): DataISO {
  return d.toISOString().slice(0, 10);
}

export function somarDias(data: DataISO, dias: number): DataISO {
  return deDate(new Date(paraDate(data).getTime() + dias * MS_DIA));
}

/** 0 = domingo, 1 = segunda, ..., 6 = sabado. */
export function diaDaSemana(data: DataISO): number {
  return paraDate(data).getUTCDay();
}

export function ehFimDeSemana(data: DataISO): boolean {
  const d = diaDaSemana(data);
  return d === 0 || d === 6;
}

/** Segunda-feira da semana ISO que contem a data. */
export function inicioDaSemana(data: DataISO): DataISO {
  const d = diaDaSemana(data);
  return somarDias(data, d === 0 ? -6 : 1 - d);
}

/** Segunda a sexta da semana ISO que contem a data. */
export function diasUteisDaSemana(data: DataISO): DataISO[] {
  const segunda = inicioDaSemana(data);
  return [0, 1, 2, 3, 4].map((i) => somarDias(segunda, i));
}

/** Numero e ano da semana ISO 8601. */
export function semanaIso(data: DataISO): { ano: number; semana: number } {
  const quinta = paraDate(somarDias(inicioDaSemana(data), 3));
  const ano = quinta.getUTCFullYear();
  const primeiroDeJaneiro = Date.UTC(ano, 0, 1);
  const semana = Math.floor((quinta.getTime() - primeiroDeJaneiro) / MS_DIA / 7) + 1;
  return { ano, semana };
}

export function chaveSemana(data: DataISO): string {
  const { ano, semana } = semanaIso(data);
  return `${ano}-W${String(semana).padStart(2, "0")}`;
}

/** dd/mm/aaaa */
export function formatarData(data: DataISO): string {
  const [a, m, d] = data.split("-");
  return `${d}/${m}/${a}`;
}

/** dd/mm */
export function formatarDiaMes(data: DataISO): string {
  const [, m, d] = data.split("-");
  return `${d}/${m}`;
}

export function nomeDoDia(data: DataISO): string {
  return NOMES_DIA[diaDaSemana(data)];
}

/** "Semana 45 · 03/11 a 07/11" */
export function rotuloSemana(data: DataISO): string {
  const dias = diasUteisDaSemana(data);
  return `Semana ${semanaIso(data).semana} · ${formatarDiaMes(dias[0])} a ${formatarDiaMes(dias[4])}`;
}

/** "quinta-feira, 6 de novembro de 2026" */
export function dataPorExtenso(data: DataISO): string {
  const d = paraDate(data);
  const dia = diaDaSemana(data);
  const nome = dia === 0 || dia === 6 ? NOMES_DIA[dia] : `${NOMES_DIA[dia]}-feira`;
  return `${nome}, ${d.getUTCDate()} de ${NOMES_MES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}

export const FUSO_ESCOLA = "America/Sao_Paulo";

/** Data de hoje no fuso da escola. */
export function hojeNaEscola(agora: Date = new Date()): DataISO {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO_ESCOLA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);
}

/** Hora (0-23) atual no fuso da escola. */
export function horaNaEscola(agora: Date = new Date()): number {
  const hora = new Intl.DateTimeFormat("en-US", {
    timeZone: FUSO_ESCOLA,
    hour: "numeric",
    hourCycle: "h23",
  }).format(agora);
  return Number(hora);
}

export function saudacao(agora: Date = new Date()): string {
  const h = horaNaEscola(agora);
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

/** Todas as datas de um mes, do dia 1 ao ultimo. */
export function diasDoMes(ano: number, mes: number): DataISO[] {
  const total = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return Array.from({ length: total }, (_, i) => deDate(new Date(Date.UTC(ano, mes - 1, i + 1))));
}
