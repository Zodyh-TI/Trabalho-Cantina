import Link from "next/link";
import { ViewTransition } from "react";
import { BotaoPreferenciasCookies } from "@/components/features/CookieBanner";

/**
 * Transicao de fluxo entre abas (2s). O template e recriado a cada navegacao, entao
 * a pagina que sai e a que entra viram um par de saida/entrada da View Transition.
 * A direcao vem do tipo marcado no link (ver tiposDeTransicao). O CSS esta em
 * globals.css, nas regras ::view-transition-*.
 */
const FLUXO = {
  "fluxo-avanca": "fluxo-avanca",
  "fluxo-volta": "fluxo-volta",
  fluxo: "fluxo",
  "entrada-app": "entrada-app",
  "saida-app": "saida-app",
  default: "fluxo",
} as const;

export default function TemplateApp({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter={FLUXO} exit={FLUXO} update="none" default="none">
      {/* O rodape vai junto com a pagina, para nao pular de lugar durante o fluxo. */}
      <div>
        {children}
        <footer className="mt-12 flex w-full flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/8 pt-4">
          <span className="text-sm text-secondary">Lanche Escolar</span>
          <BotaoPreferenciasCookies />
          <Link
            href="/cookies"
            className="focus-ring rounded text-sm text-secondary underline-offset-2 hover:text-primary hover:underline"
          >
            Política de cookies
          </Link>
        </footer>
      </div>
    </ViewTransition>
  );
}
