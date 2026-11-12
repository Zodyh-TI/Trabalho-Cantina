import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { COOKIE_CONSENTIMENTO, lerConsentimento } from "@/lib/cookies";
import { CookieBanner } from "@/components/features/CookieBanner";
import { Fundo } from "@/components/ui/Fundo";
import { Provedores } from "@/components/ui/Provedores";
import { sessaoAtual } from "@/server/sessao-atual";
import "./globals.css";

// Inter variavel com eixo optico: opsz 32 equivale ao Inter Display nos titulos.
const inter = Inter({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Lanche Escolar", template: "%s · Lanche Escolar" },
  description: "Planejamento e registro da entrega diária de lanche.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e9ebef" },
    { media: "(prefers-color-scheme: dark)", color: "#141518" },
  ],
  colorScheme: "light dark",
};

const ATRIBUTO_TEMA = { CLARO: "light", ESCURO: "dark", SISTEMA: undefined } as const;

// Renderizacao dinamica em todas as paginas: o nonce da CSP muda a cada requisicao.
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection();
  // Com a escolha ja feita, o banner nem e armado no cliente.
  const escolhido =
    lerConsentimento((await cookies()).get(COOKIE_CONSENTIMENTO)?.value ?? "") !== null;
  // Tema escolhido pelo usuario, lido no servidor: o HTML ja chega com data-theme certo.
  // Sistema (padrao) nao escreve o atributo e o CSS segue prefers-color-scheme.
  // A rota publica /avaliacao usa so prefers-color-scheme.
  const caminho = (await headers()).get("x-caminho") ?? "";
  const publica = caminho.startsWith("/avaliacao");
  const tema = publica
    ? undefined
    : ATRIBUTO_TEMA[(await sessaoAtual())?.usuario.tema ?? "SISTEMA"];
  return (
    <html lang="pt-BR" className={inter.variable} data-theme={tema}>
      <body>
        <Suspense>
          <Fundo />
        </Suspense>
        <Provedores>
          {children}
          {/* A avaliacao publica so usa um cookie estritamente necessario: sem banner. */}
          {!publica && (
            <Suspense>
              <CookieBanner escolhido={escolhido} />
            </Suspense>
          )}
        </Provedores>
      </body>
    </html>
  );
}
