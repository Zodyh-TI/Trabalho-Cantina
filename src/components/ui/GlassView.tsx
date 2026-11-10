import { createElement, forwardRef } from "react";
import { cn } from "@/lib/cn";

/**
 * Vidro Liquid Glass com a mesma API do `GlassView` do expo-glass-effect
 * (glassEffectStyle, tintColor, isInteractive). O pacote do Expo usa o
 * UIGlassEffect nativo do iOS 26 e, na web, devolve uma View comum sem efeito;
 * por isso o efeito aqui e feito em CSS (`.glass` em globals.css).
 */
export interface GlassViewProps extends React.HTMLAttributes<HTMLElement> {
  /** "regular" (padrao) ou "clear", mais transparente. */
  glassEffectStyle?: "regular" | "clear";
  /** Tinta do vidro. "accent" = azul do botao primario; "claro" = item ativo. */
  tintColor?: "accent" | "claro";
  /** Reflexo que acompanha o ponteiro e clareia no hover. */
  isInteractive?: boolean;
  as?: "div" | "nav" | "section" | "header" | "aside" | "span";
}

export const GlassView = forwardRef<HTMLElement, GlassViewProps>(function GlassView(
  {
    glassEffectStyle = "regular",
    tintColor,
    isInteractive = false,
    as = "div",
    className,
    ...props
  },
  ref,
) {
  return createElement(as, {
    ref,
    className: cn(
      "glass",
      glassEffectStyle === "clear" && "glass-clear",
      tintColor === "accent" && "glass-tint-accent",
      tintColor === "claro" && "glass-tint-claro",
      isInteractive && "glass-interativo",
      className,
    ),
    ...props,
  });
});
