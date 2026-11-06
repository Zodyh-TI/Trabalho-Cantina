// Consentimento de cookies (LGPD, guia orientativo da ANPD).
// Utilitario unico: toda leitura e gravacao de cookie nao essencial passa por aqui.

export const VERSAO_POLITICA = 1;
export const COOKIE_CONSENTIMENTO = "consentimento";
export const COOKIE_PREFERENCIAS = "preferencias";
const SEIS_MESES_S = 60 * 60 * 24 * 182;

export type CategoriaCookie = "necessario" | "funcional" | "analitico";

export interface Consentimento {
  versao: number;
  /** ISO 8601 da escolha. */
  data: string;
  categorias: { funcional: boolean; analitico: boolean };
}

export interface Preferencias {
  visao?: "semana" | "mes";
  ultimaAba?: string;
}

/** Disparado ao gravar uma escolha; e escutado pelo banner e pelas telas. */
export const EVENTO_CONSENTIMENTO = "cookies:consentimento";
/** Pede para abrir o painel de preferencias de cookies. */
export const EVENTO_ABRIR_PREFERENCIAS = "cookies:abrir-preferencias";

function valorDoCookie(cabecalhoCookie: string, nome: string): string | undefined {
  for (const parte of cabecalhoCookie.split(";")) {
    const [chave, ...resto] = parte.trim().split("=");
    if (chave === nome) return resto.join("=");
  }
  return undefined;
}

/** Interpreta o valor bruto do cookie. Versao antiga ou valor invalido valem como sem escolha. */
export function interpretarConsentimento(bruto: string | undefined): Consentimento | null {
  if (!bruto) return null;
  try {
    const dados = JSON.parse(decodeURIComponent(bruto)) as Partial<Consentimento>;
    if (dados.versao !== VERSAO_POLITICA || typeof dados.data !== "string") return null;
    return {
      versao: dados.versao,
      data: dados.data,
      categorias: {
        funcional: dados.categorias?.funcional === true,
        analitico: dados.categorias?.analitico === true,
      },
    };
  } catch {
    return null;
  }
}

/**
 * Le a escolha de cookies. No navegador usa document.cookie; no servidor, passe o
 * valor do cookie "consentimento" (cookies().get(...)?.value).
 */
export function lerConsentimento(bruto?: string): Consentimento | null {
  if (bruto !== undefined) return interpretarConsentimento(bruto);
  if (typeof document === "undefined") return null;
  return interpretarConsentimento(valorDoCookie(document.cookie, COOKIE_CONSENTIMENTO));
}

/** Cookies necessarios sempre podem; os demais so com consentimento da versao atual. */
export function podeUsar(
  categoria: CategoriaCookie,
  consentimento: Consentimento | null = lerConsentimento(),
): boolean {
  if (categoria === "necessario") return true;
  return consentimento?.categorias[categoria] === true;
}

function escrever(nome: string, valor: string, maxAge: number) {
  const seguro = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${nome}=${valor}; Path=/; Max-Age=${maxAge}; SameSite=Lax${seguro}`;
}

function apagar(nome: string) {
  escrever(nome, "", 0);
}

/** Grava a escolha e apaga cookies das categorias recusadas. */
export function gravarConsentimento(categorias: Consentimento["categorias"]): Consentimento {
  const consentimento: Consentimento = {
    versao: VERSAO_POLITICA,
    data: new Date().toISOString(),
    categorias: { funcional: categorias.funcional, analitico: categorias.analitico },
  };
  escrever(COOKIE_CONSENTIMENTO, encodeURIComponent(JSON.stringify(consentimento)), SEIS_MESES_S);

  if (!categorias.funcional) apagar(COOKIE_PREFERENCIAS);
  if (!categorias.analitico) {
    for (const parte of document.cookie.split(";")) {
      const nome = parte.trim().split("=")[0];
      if (nome.startsWith("analytics_")) apagar(nome);
    }
  }
  window.dispatchEvent(new CustomEvent(EVENTO_CONSENTIMENTO, { detail: consentimento }));
  return consentimento;
}

export function interpretarPreferencias(bruto: string | undefined): Preferencias {
  if (!bruto) return {};
  try {
    const dados = JSON.parse(decodeURIComponent(bruto)) as Preferencias;
    return {
      visao: dados.visao === "mes" || dados.visao === "semana" ? dados.visao : undefined,
      ultimaAba: typeof dados.ultimaAba === "string" ? dados.ultimaAba.slice(0, 40) : undefined,
    };
  } catch {
    return {};
  }
}

/** Preferencias funcionais; vazias sem consentimento. */
export function lerPreferencias(
  brutoPreferencias?: string,
  brutoConsentimento?: string,
): Preferencias {
  const consentimento = lerConsentimento(brutoConsentimento);
  if (!podeUsar("funcional", consentimento)) return {};
  const bruto =
    brutoPreferencias ??
    (typeof document !== "undefined"
      ? valorDoCookie(document.cookie, COOKIE_PREFERENCIAS)
      : undefined);
  return interpretarPreferencias(bruto);
}

/** Grava uma preferencia funcional. Sem consentimento, nao grava nada. */
export function gravarPreferencia(mudanca: Preferencias): boolean {
  if (!podeUsar("funcional")) return false;
  const atuais = lerPreferencias();
  escrever(
    COOKIE_PREFERENCIAS,
    encodeURIComponent(JSON.stringify({ ...atuais, ...mudanca })),
    SEIS_MESES_S,
  );
  return true;
}

export function abrirPreferenciasDeCookies() {
  window.dispatchEvent(new Event(EVENTO_ABRIR_PREFERENCIAS));
}
