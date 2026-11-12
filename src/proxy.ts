import { NextResponse, type NextRequest } from "next/server";
import { gerarNonce, politicaDeConteudo } from "@/lib/cabecalhos";
import { nomeCookieSessao, opcoesCookieSessao, validarSessao } from "@/lib/session";

// Unicas rotas acessiveis sem login: a tela de entrada, a politica de cookies (linkada no
// login; a LGPD pede que ela possa ser lida antes do consentimento) e a avaliacao anonima
// dos alunos (aberta por QR code no refeitorio). Todo o resto, inclusive enderecos
// inexistentes e a vitrine /dev, exige sessao.
const ROTAS_PUBLICAS = ["/login", "/cookies", "/avaliacao"];

function ehPublica(caminho: string): boolean {
  return ROTAS_PUBLICAS.some((rota) => caminho === rota || caminho.startsWith(`${rota}/`));
}

/**
 * Roda antes de toda pagina: valida a sessao no banco (redirecionando para /login),
 * renova o cookie perto de expirar e aplica a CSP com nonce.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const nome = nomeCookieSessao();
  const token = request.cookies.get(nome)?.value;
  const sessao = token ? await validarSessao(token) : null;

  const nonce = gerarNonce();
  const csp = politicaDeConteudo(nonce, process.env.NODE_ENV === "development");

  let resposta: NextResponse;
  if (!sessao && !ehPublica(pathname)) {
    resposta = NextResponse.redirect(new URL("/login", request.url));
    if (token) resposta.cookies.delete(nome);
  } else if (
    sessao?.usuario.deveTrocarSenha &&
    pathname !== "/configuracoes" &&
    !ehPublica(pathname)
  ) {
    // Senha inicial: nada alem de Configuracoes ate a troca.
    resposta = NextResponse.redirect(new URL("/configuracoes", request.url));
  } else if (sessao && (pathname === "/login" || pathname === "/")) {
    resposta = NextResponse.redirect(
      new URL(sessao.usuario.deveTrocarSenha ? "/configuracoes" : "/painel", request.url),
    );
  } else {
    const cabecalhos = new Headers(request.headers);
    cabecalhos.set("x-nonce", nonce);
    // O layout raiz usa o caminho para nao aplicar o tema do usuario na rota publica.
    cabecalhos.set("x-caminho", pathname);
    cabecalhos.set("Content-Security-Policy", csp);
    resposta = NextResponse.next({ request: { headers: cabecalhos } });
    if (sessao?.renovada && token) resposta.cookies.set(nome, token, opcoesCookieSessao());
  }

  resposta.headers.set("Content-Security-Policy", csp);
  return resposta;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|bg/|robots.txt).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
