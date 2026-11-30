// Carga: muitos usuarios ao mesmo tempo. Rajada de logins, equipe navegando e salvando,
// e uma turma inteira abrindo a avaliacao pelo QR code. Mede latencia e erros.
// Uso: npx tsx tests/simulacao/carga.mts   (SIM_USUARIOS, SIM_SEGUNDOS ajustam o tamanho)
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { ADMIN, OPERADOR, OPERADOR2, acao, login, pagina, percentil } from "./comum";

const USUARIOS = Number(process.env.SIM_USUARIOS ?? 40);
const SEGUNDOS = Number(process.env.SIM_SEGUNDOS ?? 45);
const ALUNOS = Number(process.env.SIM_ALUNOS ?? 60);
const ip = () => `192.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;

interface Medida {
  tipo: string;
  status: number;
  ms: number;
  erro?: string;
}
const medidas: Medida[] = [];

async function medir(
  tipo: string,
  f: () => Promise<{ status: number; ms: number; texto?: string }>,
) {
  try {
    const r = await f();
    const interno =
      r.texto && /Não foi possível concluir/.test(r.texto) ? "erro interno" : undefined;
    medidas.push({ tipo, status: r.status, ms: r.ms, erro: interno });
  } catch (e) {
    medidas.push({ tipo, status: 0, ms: 0, erro: e instanceof Error ? e.message : String(e) });
  }
}

const PAGINAS_EQUIPE = [
  "/painel",
  "/cardapio",
  "/cardapio?visao=semana",
  "/itens",
  "/estoque",
  "/ocorrencias",
  "/calendario",
  "/configuracoes",
];
const sortear = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

// 1) Rajada: todos entram ao mesmo tempo (inicio do turno).
const contas = [ADMIN, OPERADOR, OPERADOR2];
const t0 = performance.now();
const logins = await Promise.all(
  Array.from({ length: USUARIOS }, async (_, i) => {
    const c = contas[i % contas.length];
    const r = await login(c.email, c.senha, ip());
    medidas.push({
      tipo: "login",
      status: r.resposta.status,
      ms: r.resposta.ms,
      erro: r.cookie ? undefined : "sem sessao",
    });
    return { cookie: r.cookie, admin: c === ADMIN };
  }),
);
const tLogin = performance.now() - t0;
const sessoes = logins.filter((l) => l.cookie) as Array<{ cookie: string; admin: boolean }>;
console.log(`Logins: ${sessoes.length}/${USUARIOS} em ${(tLogin / 1000).toFixed(1)} s`);

// 2) Equipe usando o sistema durante SEGUNDOS: navega, as vezes salva algo.
const fim = Date.now() + SEGUNDOS * 1000;
async function usuario(s: { cookie: string; admin: boolean }) {
  while (Date.now() < fim) {
    const sorte = Math.random();
    if (sorte < 0.8) {
      const r = sortear(PAGINAS_EQUIPE);
      await medir(`GET ${r.split("?")[0]}`, () => pagina(r, { cookie: s.cookie }));
    } else if (sorte < 0.9) {
      await medir("acao tema", () =>
        acao("definirTemaAcao", [{ tema: sortear(["CLARO", "ESCURO", "SISTEMA"]) }], {
          cookie: s.cookie,
        }),
      );
    } else if (sorte < 0.95) {
      await medir("acao previaOcorrencia", () =>
        acao("previaOcorrenciaAcao", [{ data: "2026-11-25" }], { cookie: s.cookie }),
      );
    } else {
      await medir("acao marcarSolicitado (invalida)", () =>
        acao("marcarSolicitadoAcao", [{ itemId: "nao-existe" }], { cookie: s.cookie }),
      );
    }
    // Pausa de leitura curta (1 a 3 s nas pessoas reais; aqui menor para estressar).
    await new Promise((r) => setTimeout(r, 100 + Math.random() * 400));
  }
}
// 3) Ao mesmo tempo, uma turma abre a avaliacao pelo QR code.
async function aluno() {
  await new Promise((r) => setTimeout(r, Math.random() * SEGUNDOS * 500));
  await medir("GET /avaliacao", () => pagina("/avaliacao", { ip: ip() }));
}
const t1 = performance.now();
await Promise.all([...sessoes.map(usuario), ...Array.from({ length: ALUNOS }, aluno)]);
const duracao = (performance.now() - t1) / 1000;

// Resumo por tipo.
const tipos = [...new Set(medidas.map((m) => m.tipo))].sort();
const linhas = tipos.map((t) => {
  const ms = medidas.filter((m) => m.tipo === t);
  const erros = ms.filter((m) => m.status === 0 || m.status >= 500 || m.erro).length;
  const tempos = ms.filter((m) => m.status).map((m) => m.ms);
  return {
    tipo: t,
    n: ms.length,
    erros,
    p50: Math.round(percentil(tempos, 50)),
    p95: Math.round(percentil(tempos, 95)),
    max: Math.round(Math.max(0, ...tempos)),
  };
});
console.table(linhas);
const total = medidas.length;
const erros = medidas.filter((m) => m.status === 0 || m.status >= 500 || m.erro);
const resumo = {
  usuarios: USUARIOS,
  alunos: ALUNOS,
  segundos: SEGUNDOS,
  requisicoes: total,
  porSegundo: Math.round(total / duracao),
  erros: erros.length,
  exemplosDeErro: [...new Set(erros.map((e) => `${e.tipo}: ${e.status} ${e.erro ?? ""}`))].slice(
    0,
    10,
  ),
  loginRajadaSegundos: Number((tLogin / 1000).toFixed(1)),
  linhas,
};
console.log(JSON.stringify({ ...resumo, linhas: undefined }, null, 2));
mkdirSync("tests/simulacao/resultados", { recursive: true });
writeFileSync(
  `tests/simulacao/resultados/carga-${process.env.SIM_RODADA ?? "atual"}.json`,
  JSON.stringify(resumo, null, 2),
);
process.exitCode = erros.length ? 1 : 0;
