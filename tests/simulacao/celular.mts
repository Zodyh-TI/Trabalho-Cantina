// Largura no celular: nenhuma tela pode ficar mais larga que o aparelho (senao o dock e o
// avatar saem da tela). Antes, grava uma avaliacao com uma "palavra" de 450 caracteres,
// como um link colado por um aluno. Uso: npx tsx tests/simulacao/celular.mts
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { BASE, OPERADOR2, acaoFormulario, pagina } from "./comum";

const p0 = await pagina("/avaliacao");
const token = /name="token" value="([^"]+)"/.exec(p0.texto)?.[1];
const entregaId = /name="entregaId" value="([^"]+)"/.exec(p0.texto)?.[1];
if (token && entregaId) {
  await new Promise((r) => setTimeout(r, 3300));
  await acaoFormulario(
    "enviarAvaliacaoAcao",
    {
      token,
      entregaId,
      prontuario: `CJ${String(Date.now()).slice(-7)}`,
      nota: "2",
      comentario: `https://exemplo.com/${"a".repeat(430)}`,
      turma: "",
      site: "",
    },
    { ip: "100.64.0.1" },
  );
}

const browser = await chromium.launch();
const ctx = await browser.newContext({
  baseURL: BASE,
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
const valor = encodeURIComponent(
  JSON.stringify({
    versao: 1,
    data: new Date().toISOString(),
    categorias: { funcional: false, analitico: false },
  }),
);
await ctx.addCookies([{ name: "consentimento", value: valor, url: BASE }]);
const page = await ctx.newPage();
await page.goto("/login");
await page.getByLabel("E-mail").fill(OPERADOR2.email);
await page.getByLabel("Senha", { exact: true }).fill(OPERADOR2.senha);
await page.getByRole("button", { name: "Entrar" }).click();
await page.waitForURL(/painel/);

const rotas = [
  "/painel",
  "/cardapio",
  "/cardapio?visao=semana",
  "/itens",
  "/estoque",
  "/ocorrencias",
  "/ocorrencias?origem=ALUNO",
  "/calendario",
  "/configuracoes",
  "/avaliacao",
  "/cookies",
];
const resultado: Array<{
  rota: string;
  largura: number;
  dockVisivel: boolean | null;
  ok: boolean;
}> = [];
for (const rota of rotas) {
  await page.goto(rota);
  await page.waitForTimeout(2500);
  const r = await page.evaluate(() => {
    const dock = [...document.querySelectorAll('a[href="/painel"]')]
      .map((a) => a.getBoundingClientRect())
      .find((x) => x.width > 0);
    return {
      largura: document.documentElement.scrollWidth,
      dockVisivel: dock
        ? dock.bottom <= window.innerHeight && dock.right <= window.innerWidth
        : null,
    };
  });
  const ok = r.largura <= 390 && r.dockVisivel !== false;
  resultado.push({ rota, ...r, ok });
  console.log(
    `[${ok ? "OK   " : "FALHA"}] ${rota.padEnd(26)} largura ${r.largura}px, dock ${r.dockVisivel === null ? "n/a" : r.dockVisivel ? "visivel" : "FORA DA TELA"}`,
  );
}
await browser.close();
mkdirSync("tests/simulacao/resultados", { recursive: true });
writeFileSync(
  `tests/simulacao/resultados/celular-${process.env.SIM_RODADA ?? "atual"}.json`,
  JSON.stringify(resultado, null, 2),
);
process.exitCode = resultado.some((r) => !r.ok) ? 1 : 0;
