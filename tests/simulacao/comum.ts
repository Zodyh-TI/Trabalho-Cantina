// Utilitarios da simulacao: chama Server Actions direto por HTTP (como um atacante ou um
// cliente rapido faria), faz login e coleta tempos. Roda contra um servidor de producao
// isolado (ver tests/simulacao/README.md), nunca contra o banco de desenvolvimento.
import { readFileSync } from "node:fs";

export const BASE = process.env.SIM_URL ?? "http://localhost:3200";
export const DIST = process.env.NEXT_DIST_DIR ?? ".next-sim";

interface Acao {
  id: string;
  caminho: string;
}

function caminhoDoWorker(worker: string): string {
  // "app/(app)/cardapio/page" -> "/cardapio"
  const partes = worker
    .replace(/^app\//, "")
    .replace(/\/page$/, "")
    .split("/")
    .filter((p) => !/^\(.*\)$/.test(p));
  return `/${partes.join("/")}`;
}

let acoes: Map<string, Acao> | undefined;

export function mapaDeAcoes(): Map<string, Acao> {
  if (acoes) return acoes;
  const manifesto = JSON.parse(
    readFileSync(`${DIST}/server/server-reference-manifest.json`, "utf8"),
  ) as { node: Record<string, { workers: Record<string, unknown>; exportedName?: string }> };
  acoes = new Map();
  for (const [id, v] of Object.entries(manifesto.node)) {
    const workers = Object.keys(v.workers);
    const preferido = workers.find((w) => w.includes("(app)")) ?? workers[0];
    if (v.exportedName) acoes.set(v.exportedName, { id, caminho: caminhoDoWorker(preferido) });
  }
  return acoes;
}

export interface Resposta {
  status: number;
  texto: string;
  ms: number;
  /** Valor devolvido pela action (linha "1:" do protocolo RSC), quando houver. */
  valor: unknown;
  setCookie: string[];
}

export interface OpcoesChamada {
  cookie?: string;
  origem?: string | null;
  ip?: string;
}

function extrairValor(texto: string): unknown {
  // A action devolve o valor numa linha "N:{...}"; com revalidacao, a resposta traz
  // tambem a arvore da pagina, entao procura a primeira linha com "ok".
  for (const linha of texto.split("\n")) {
    const m = /^[0-9a-f]+:(\{"ok":.*)$/.exec(linha);
    if (!m) continue;
    try {
      return JSON.parse(m[1]);
    } catch {
      return m[1];
    }
  }
  return undefined;
}

async function postar(
  nome: string,
  corpo: BodyInit,
  tipo: string | undefined,
  o: OpcoesChamada,
): Promise<Resposta> {
  const acao = mapaDeAcoes().get(nome);
  if (!acao) throw new Error(`Action desconhecida: ${nome}`);
  const cabecalhos: Record<string, string> = {
    "Next-Action": acao.id,
    Accept: "text/x-component",
  };
  if (tipo) cabecalhos["Content-Type"] = tipo;
  if (o.origem !== null) cabecalhos.Origin = o.origem ?? BASE;
  if (o.cookie) cabecalhos.Cookie = o.cookie;
  if (o.ip) cabecalhos["X-Forwarded-For"] = o.ip;
  const inicio = performance.now();
  const r = await fetch(BASE + acao.caminho, {
    method: "POST",
    headers: cabecalhos,
    body: corpo,
    redirect: "manual",
  });
  const texto = await r.text();
  return {
    status: r.status,
    texto,
    ms: performance.now() - inicio,
    valor: extrairValor(texto),
    setCookie: r.headers.getSetCookie(),
  };
}

/** Action com argumentos JSON simples (o formato que o React usa para objetos puros). */
export function acao(nome: string, args: unknown[], o: OpcoesChamada = {}) {
  return postar(nome, JSON.stringify(args), "text/plain;charset=UTF-8", o);
}

/** Action de formulario com useActionState: (estadoAnterior, FormData). */
export function acaoFormulario(
  nome: string,
  campos: Record<string, string>,
  o: OpcoesChamada = {},
) {
  // O React le o corpo em fluxo: os campos do FormData vem antes da raiz "0".
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.append(`_1_${k}`, v);
  fd.append("0", JSON.stringify([null, "$K1"]));
  return postar(nome, fd, undefined, o);
}

/** Action que recebe um FormData direto como primeiro argumento. */
export function acaoFormData(
  nome: string,
  campos: Record<string, string | Blob>,
  o: OpcoesChamada = {},
) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campos)) fd.append(`_1_${k}`, v);
  fd.append("0", JSON.stringify(["$K1"]));
  return postar(nome, fd, undefined, o);
}

export function cookieDeSessao(setCookie: string[]): string | undefined {
  const c = setCookie.find((s) => /^(__Host-)?sessao=/.test(s) && !/sessao=;/.test(s));
  return c?.split(";")[0];
}

export async function login(email: string, senha: string, ip?: string) {
  const r = await acaoFormulario("entrar", { email, senha }, { ip });
  return { resposta: r, cookie: cookieDeSessao(r.setCookie) };
}

export async function pagina(caminho: string, o: OpcoesChamada = {}) {
  const inicio = performance.now();
  const r = await fetch(BASE + caminho, {
    headers: {
      ...(o.cookie ? { Cookie: o.cookie } : {}),
      ...(o.ip ? { "X-Forwarded-For": o.ip } : {}),
    },
    redirect: "manual",
  });
  const texto = await r.text();
  return { status: r.status, texto, ms: performance.now() - inicio, headers: r.headers };
}

export function percentil(valores: number[], p: number): number {
  if (valores.length === 0) return 0;
  const ord = [...valores].sort((a, b) => a - b);
  return ord[Math.min(ord.length - 1, Math.floor((p / 100) * ord.length))];
}

export const ADMIN = {
  email: process.env.SEED_ADMIN_EMAIL ?? "luiscae@ifsp.edu.br",
  senha: process.env.SEED_ADMIN_PASSWORD ?? "",
};
export const OPERADOR = { email: "operador@ifsp.edu.br", senha: "operador-e2e-senha" };
export const OPERADOR2 = { email: "operador2@ifsp.edu.br", senha: "operador-e2e-senha" };
