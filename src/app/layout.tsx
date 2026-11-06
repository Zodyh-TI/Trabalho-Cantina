import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { COOKIE_CONSENTIMENTO, lerConsentimento } from "@/lib/cookies";
import { CookieBanner } from "@/components/features/CookieBanner";
import { Fundo } from "@/components/ui/Fundo";
import { Provedores } from "@/components/ui/Provedores";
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
  themeColor: "#141518",
  colorScheme: "dark",
};

// Renderizacao dinamica em todas as paginas: o nonce da CSP muda a cada requisicao.
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection();
  // Com a escolha ja feita, o banner nem e armado no cliente.
  const escolhido =
    lerConsentimento((await cookies()).get(COOKIE_CONSENTIMENTO)?.value ?? "") !== null;
  return (
    <html lang="pt-BR" className={inter.variable}>
      <body>
        <Suspense>
          <Fundo />
        </Suspense>
        <Provedores>
          {children}
          <Suspense>
            <CookieBanner escolhido={escolhido} />
          </Suspense>
        </Provedores>
      </body>
    </html>
  );
}
