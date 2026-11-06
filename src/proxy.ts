import { NextResponse, type NextRequest } from "next/server";
import { nomeCookieSessao, opcoesCookieSessao, validarSessao } from "@/lib/session";

const ROTAS_PUBLICAS = [
  "/login",
  "/cookies",
  // Vitrine de componentes, so existe em desenvolvimento.
  ...(process.env.NODE_ENV === "development" ? ["/dev"] : []),
];

function ehPublica(caminho: string): boolean {
  return ROTAS_PUBLICAS.some((rota) => caminho === rota || caminho.startsWith(`${rota}/`));
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const nome = nomeCookieSessao();
  const token = request.cookies.get(nome)?.value;
  const sessao = token ? await validarSessao(token) : null;

  if (!sessao && !ehPublica(pathname)) {
    const resposta = NextResponse.redirect(new URL("/login", request.url));
    if (token) resposta.cookies.delete(nome);
    return resposta;
  }

  if (sessao && (pathname === "/login" || pathname === "/")) {
    return NextResponse.redirect(new URL("/painel", request.url));
  }

  const resposta = NextResponse.next();
  if (sessao?.renovada && token) resposta.cookies.set(nome, token, opcoesCookieSessao());
  return resposta;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|bg/|fonts/|robots.txt).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
