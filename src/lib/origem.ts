import "server-only";

/**
 * Confere o cabecalho Origin de uma requisicao que altera dados.
 * Aceita a origem configurada em APP_ORIGIN ou a do proprio Host.
 */
export function origemPermitida(cabecalhos: Headers, appOrigin?: string): boolean {
  const origem = cabecalhos.get("origin");
  if (!origem) return false;
  let url: URL;
  try {
    url = new URL(origem);
  } catch {
    return false;
  }
  if (appOrigin && url.origin === new URL(appOrigin).origin) return true;
  const host = cabecalhos.get("x-forwarded-host") ?? cabecalhos.get("host");
  return host !== null && url.host === host;
}

/**
 * IP de quem fez a requisicao, para os limites de tentativas (login e avaliacao).
 *
 * O X-Forwarded-For e uma lista "cliente, proxy1, proxy2..." e o cliente pode escrever o
 * que quiser no comeco dela. So as entradas acrescentadas pelos nossos proxies sao
 * confiaveis: com PROXIES_CONFIAVEIS=N (padrao 1, um proxy reverso como nginx, Caddy ou
 * Cloudflare na frente do app), vale a N-esima entrada a partir do fim. Sem proxy na
 * frente, o proprio Next preenche o cabecalho com o IP do socket quando ele nao vem.
 * Nunca usar a primeira entrada: trocar esse valor a cada tentativa burlava o bloqueio.
 */
export function ipDaRequisicao(
  cabecalhos: Headers,
  proxiesConfiaveis = lerProxiesConfiaveis(),
): string {
  const lista = (cabecalhos.get("x-forwarded-for") ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (lista.length > 0) {
    const i = Math.max(0, lista.length - Math.max(1, proxiesConfiaveis));
    return lista[i].slice(0, 64);
  }
  return cabecalhos.get("x-real-ip")?.trim().slice(0, 64) || "desconhecido";
}

function lerProxiesConfiaveis(): number {
  const n = Number(process.env.PROXIES_CONFIAVEIS ?? 1);
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : 1;
}
