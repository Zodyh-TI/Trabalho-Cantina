"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { cn } from "@/lib/cn";
import { escalaPara, mapaDataUrl } from "@/lib/liquid-glass/displacement";

/**
 * Liquid Glass fiel ao iOS: centro limpo (desfoque de 2px), lente nas bordas (refracao
 * real por filtro SVG com mapa de deslocamento calculado por fisica), reflexo especular
 * na borda, brilho que segue o ponteiro e material elastico no press.
 *
 * Camadas, de tras para frente: refracao (backdrop-filter), tinta, brilho movel, reflexo
 * especular (::before) e o conteudo. A refracao via `backdrop-filter: url()` so funciona
 * no Chromium: fora dele (ou sem suporte), a classe `lg-refraction` nao entra e fica o
 * fallback de centro limpo (blur 6px), com reflexo, brilho e elastico.
 *
 * Use so no chrome (barra, dock, botoes redondos, cards de metrica, login, modais).
 * Tabelas, formularios e graficos usam a superficie forte, sem refracao.
 */
export interface LiquidGlassProps extends React.HTMLAttributes<HTMLElement> {
  /** "regular": mais tinta, para barras e paineis com texto. "clear": quase sem tinta. */
  variant?: "regular" | "clear";
  /** Raio em px, ou "pill" (metade da menor dimensao). Padrao: o raio do CSS. */
  radius?: number | "pill";
  as?: "div" | "nav" | "section" | "header" | "aside" | "span" | "button" | "article";
  /** Liga o brilho que segue o ponteiro e o efeito elastico no press. */
  interactive?: boolean;
  /** Desliga a refracao (mantem o resto do material). Padrao: ligada. */
  refraction?: boolean;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
}

// Suporte a refracao: backdrop-filter com url() e motor Chromium (o unico que aplica).
let suporteCache: boolean | null = null;
function detectarRefracao(): boolean {
  if (suporteCache !== null) return suporteCache;
  if (typeof window === "undefined" || typeof CSS === "undefined") return false;
  const chromium =
    "userAgentData" in navigator &&
    Array.isArray((navigator as { userAgentData?: { brands?: unknown[] } }).userAgentData?.brands);
  suporteCache = chromium && CSS.supports("backdrop-filter", "url(#lg-teste)");
  return suporteCache;
}
const assinarNada = () => () => {};
export function useSuporteRefracao(): boolean {
  return useSyncExternalStore(assinarNada, detectarRefracao, () => false);
}

interface Mapa {
  url: string;
  largura: number;
  altura: number;
  escala: number;
}

function raioDoElemento(el: HTMLElement, radius: LiquidGlassProps["radius"]): number {
  const { width, height } = el.getBoundingClientRect();
  const metade = Math.min(width, height) / 2;
  if (radius === "pill") return metade;
  if (typeof radius === "number") return Math.min(radius, metade);
  const css = parseFloat(getComputedStyle(el).borderTopLeftRadius);
  return Math.min(Number.isFinite(css) ? css : 0, metade);
}

export const LiquidGlass = forwardRef<HTMLElement, LiquidGlassProps>(function LiquidGlass(
  {
    variant = "regular",
    radius,
    as = "div",
    interactive = false,
    refraction = true,
    className,
    style,
    children,
    onPointerMove,
    onPointerLeave,
    ...props
  },
  refExterno,
) {
  const id = `lg-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const elRef = useRef<HTMLElement | null>(null);
  const suporte = useSuporteRefracao();
  const refrata = refraction && suporte;
  const [mapa, setMapa] = useState<Mapa | null>(null);
  const quadro = useRef(0);

  const setRef = useCallback(
    (el: HTMLElement | null) => {
      elRef.current = el;
      if (typeof refExterno === "function") refExterno(el);
      else if (refExterno) refExterno.current = el;
    },
    [refExterno],
  );

  // Gera o mapa para o tamanho e o raio exatos; regera no redimensionamento (100ms).
  useEffect(() => {
    const el = elRef.current;
    if (!refrata || !el) return;
    let espera: ReturnType<typeof setTimeout> | undefined;
    const gerar = () => {
      const { width, height } = el.getBoundingClientRect();
      if (width < 4 || height < 4) return;
      const url = mapaDataUrl(width, height, raioDoElemento(el, radius));
      if (!url) return;
      setMapa((atual) =>
        atual && atual.url === url
          ? atual
          : {
              url,
              largura: Math.round(width),
              altura: Math.round(height),
              escala: escalaPara(width, height),
            },
      );
    };
    gerar();
    const observador = new ResizeObserver(() => {
      clearTimeout(espera);
      espera = setTimeout(gerar, 100);
    });
    observador.observe(el);
    return () => {
      clearTimeout(espera);
      observador.disconnect();
    };
  }, [refrata, radius]);

  // Inclinacao do aparelho (celular), quando o navegador entrega sem pedir permissao.
  useEffect(() => {
    const el = elRef.current;
    if (!interactive || !el || typeof window === "undefined") return;
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const Evento = window.DeviceOrientationEvent as unknown as
      { requestPermission?: unknown } | undefined;
    if (!Evento || typeof Evento.requestPermission === "function") return;
    const aoInclinar = (e: DeviceOrientationEvent) => {
      const x = Math.max(-30, Math.min(30, e.gamma ?? 0));
      const y = Math.max(-30, Math.min(30, (e.beta ?? 45) - 45));
      el.style.setProperty("--lg-x", `${50 + (x / 30) * 50}%`);
      el.style.setProperty("--lg-y", `${50 + (y / 30) * 50}%`);
      el.style.setProperty("--lg-angulo", `${135 + x}deg`);
    };
    window.addEventListener("deviceorientation", aoInclinar);
    return () => window.removeEventListener("deviceorientation", aoInclinar);
  }, [interactive]);

  const aoMover = (e: React.PointerEvent<HTMLElement>) => {
    onPointerMove?.(e);
    if (!interactive || e.pointerType === "touch") return;
    const el = e.currentTarget;
    const { clientX, clientY } = e;
    cancelAnimationFrame(quadro.current);
    quadro.current = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      const x = ((clientX - r.left) / r.width) * 100;
      const y = ((clientY - r.top) / r.height) * 100;
      // O reflexo especular gira para o lado do ponteiro.
      const angulo =
        (Math.atan2(clientY - (r.top + r.height / 2), clientX - (r.left + r.width / 2)) * 180) /
          Math.PI +
        225;
      el.style.setProperty("--lg-x", `${x}%`);
      el.style.setProperty("--lg-y", `${y}%`);
      el.style.setProperty("--lg-angulo", `${angulo}deg`);
      el.style.setProperty("--lg-brilho", "1");
    });
  };
  const aoSair = (e: React.PointerEvent<HTMLElement>) => {
    onPointerLeave?.(e);
    if (!interactive) return;
    cancelAnimationFrame(quadro.current);
    e.currentTarget.style.setProperty("--lg-brilho", "0");
  };

  const estilo: React.CSSProperties = { ...style };
  if (typeof radius === "number") estilo.borderRadius = radius;
  if (radius === "pill") estilo.borderRadius = 9999;

  const Tag = as as React.ElementType;
  return (
    <Tag
      ref={setRef}
      className={cn(
        "lg",
        variant === "clear" ? "lg-clear" : "lg-regular",
        interactive && "lg-interativo",
        refrata && mapa && "lg-refraction",
        className,
      )}
      style={estilo}
      onPointerMove={aoMover}
      onPointerLeave={aoSair}
      {...props}
    >
      <span
        aria-hidden
        className="lg-camada lg-refracao"
        style={
          refrata && mapa
            ? {
                backdropFilter: `url(#${id}) blur(2px) saturate(160%)`,
                WebkitBackdropFilter: `url(#${id}) blur(2px) saturate(160%)`,
              }
            : undefined
        }
      />
      {refrata && mapa && (
        <svg aria-hidden className="lg-svg" width="0" height="0" focusable="false">
          <filter
            id={id}
            x="0"
            y="0"
            width={mapa.largura}
            height={mapa.altura}
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feImage
              href={mapa.url}
              x="0"
              y="0"
              width={mapa.largura}
              height={mapa.altura}
              preserveAspectRatio="none"
              result="mapa"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="mapa"
              scale={mapa.escala}
              xChannelSelector="R"
              yChannelSelector="G"
              result="refratado"
            />
            <feColorMatrix in="refratado" type="saturate" values="1.15" />
          </filter>
        </svg>
      )}
      <span aria-hidden className="lg-camada lg-tinta" />
      {interactive && <span aria-hidden className="lg-camada lg-brilho" />}
      {children}
    </Tag>
  );
});
