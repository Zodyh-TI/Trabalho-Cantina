import { CalendarDays, LayoutGrid, Package, Settings, UtensilsCrossed } from "lucide-react";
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
  { href: "/calendario", rotulo: "Calendário", icone: CalendarDays },
  { href: "/configuracoes", rotulo: "Configurações", icone: Settings },
];

export function secaoAtiva(pathname: string): Secao | undefined {
  return SECOES.find((s) => pathname === s.href || pathname.startsWith(`${s.href}/`));
}
