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

export function ipDaRequisicao(cabecalhos: Headers): string {
  const encaminhado = cabecalhos.get("x-forwarded-for")?.split(",")[0]?.trim();
  return encaminhado || cabecalhos.get("x-real-ip") || "desconhecido";
}
