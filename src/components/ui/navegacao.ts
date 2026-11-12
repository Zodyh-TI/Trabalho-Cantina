import {
  Boxes,
  CalendarDays,
  LayoutGrid,
  MessageSquareWarning,
  Package,
  Settings,
  UtensilsCrossed,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface Secao {
  href: string;
  rotulo: string;
  icone: LucideIcon;
}

export const SECOES: readonly Secao[] = [
  { href: "/painel", rotulo: "Painel", icone: LayoutGrid },
  { href: "/cardapio", rotulo: "Cardápio", icone: UtensilsCrossed },
  { href: "/itens", rotulo: "Itens", icone: Package },
  { href: "/estoque", rotulo: "Estoque", icone: Boxes },
  { href: "/ocorrencias", rotulo: "Ocorrências", icone: MessageSquareWarning },
  { href: "/calendario", rotulo: "Calendário", icone: CalendarDays },
  { href: "/configuracoes", rotulo: "Configurações", icone: Settings },
];

export function secaoAtiva(pathname: string): Secao | undefined {
  return SECOES.find((s) => pathname === s.href || pathname.startsWith(`${s.href}/`));
}

/** Tipos de transicao de pagina (lidos pelo <ViewTransition> em app/(app)/template.tsx). */
export const FLUXO_AVANCA = "fluxo-avanca";
export const FLUXO_VOLTA = "fluxo-volta";

/**
 * Direcao do fluxo entre abas: para uma aba mais a direita na barra, a pagina
 * atual sai para a esquerda e a nova entra pela direita; o inverso ao voltar.
 * Destinos fora das secoes (ou a mesma secao) usam o fluxo sem direcao.
 */
export function tiposDeTransicao(de: string, para: string): string[] {
  const caminho = para.split(/[?#]/)[0];
  const i = SECOES.findIndex((s) => s.href === secaoAtiva(de)?.href);
  const j = SECOES.findIndex((s) => s.href === secaoAtiva(caminho)?.href);
  if (i < 0 || j < 0 || i === j) return ["fluxo"];
  return [j > i ? FLUXO_AVANCA : FLUXO_VOLTA];
}
