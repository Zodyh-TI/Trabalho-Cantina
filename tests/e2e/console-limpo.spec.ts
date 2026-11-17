// Visita todas as rotas como admin, nos temas claro e escuro e nas larguras de celular e
// desktop, abre os modais principais e falha em qualquer erro ou aviso no console, erro de
// hidratacao, excecao nao tratada ou resposta 4xx/5xx inesperada.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { entrar } from "./ajuda";

type Tema = "light" | "dark";

interface Problemas {
  lista: string[];
}

/** Respostas de erro esperadas: nenhuma por enquanto. */
const RESPOSTAS_ESPERADAS: RegExp[] = [];

function vigiar(page: Page, problemas: Problemas) {
  page.on("console", (msg) => {
    const tipo = msg.type();
    if (tipo !== "error" && tipo !== "warning") return;
    problemas.lista.push(`[console.${tipo}] ${page.url()} :: ${msg.text()}`);
  });
  page.on("pageerror", (erro) => {
    problemas.lista.push(`[excecao] ${page.url()} :: ${erro.message}`);
  });
  page.on("response", (resposta) => {
    const status = resposta.status();
    if (status < 400) return;
    const url = resposta.url();
    if (RESPOSTAS_ESPERADAS.some((r) => r.test(url))) return;
    problemas.lista.push(`[rede ${status}] ${url}`);
  });
}

/** Abre um modal pelo botao e fecha com Esc, esperando a animacao de saida. */
async function abrirEFechar(page: Page, botao: string | RegExp, dialogo?: string | RegExp) {
  const gatilho = page.getByRole("button", { name: botao }).first();
  if ((await gatilho.count()) === 0 || !(await gatilho.isVisible())) return;
  await gatilho.click();
  const modal = page.getByRole("dialog", dialogo ? { name: dialogo } : undefined).first();
  await expect(modal).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

async function visitar(page: Page, caminho: string) {
  const resposta = await page.goto(caminho);
  expect(resposta?.status(), caminho).toBeLessThan(400);
  await page.waitForLoadState("networkidle");
  // Hidratacao concluida: um quadro a mais para efeitos de montagem.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
}

async function percorrer(browser: Browser, tema: Tema, largura: number) {
  const contexto = await browser.newContext({
    colorScheme: tema,
    viewport: { width: largura, height: largura < 768 ? 812 : 900 },
    storageState: "tests/e2e/.estado/consentido.json",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
  });
  const page = await contexto.newPage();
  const problemas: Problemas = { lista: [] };
  vigiar(page, problemas);

  // Rotas publicas, sem sessao.
  for (const caminho of ["/login", "/cookies", "/avaliacao"]) await visitar(page, caminho);

  await entrar(page);
  await page.waitForURL(/\/painel$/);

  await visitar(page, "/painel");
  await abrirEFechar(page, "Registrar entrega", /Registrar entrega|Corrigir quantidade/);

  await visitar(page, "/cardapio?visao=semana");
  await abrirEFechar(page, /^(Registrar entrega|Corrigir quantidade)/);

  await visitar(page, "/cardapio?visao=mes");
  await abrirEFechar(page, "Limpar mês", "Limpar mês");
  await abrirEFechar(page, /^(Registrar entrega|Corrigir quantidade)/);

  await visitar(page, "/estoque");
  await abrirEFechar(page, "Registrar recebimento", "Registrar recebimento");
  await abrirEFechar(page, "Fornecedores");
  await abrirEFechar(page, /^(Registrar entrega|Corrigir quantidade)/);

  await visitar(page, "/itens");
  await abrirEFechar(page, "Novo item", "Novo item");

  await visitar(page, "/calendario");
  await abrirEFechar(page, "Cadastrar feriado não previsto", "Feriado não previsto");
  const dia = page.locator('[data-testid^="dia-"]').first();
  if (await dia.isVisible()) {
    await dia.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await abrirEFechar(page, "Cadastrar feriado não previsto", "Feriado não previsto");

  await visitar(page, "/ocorrencias");
  await abrirEFechar(page, "Registrar ocorrência", "Registrar ocorrência");
  await abrirEFechar(page, "Gerar relatório PDF", "Relatório de avaliações");

  await visitar(page, "/configuracoes");
  await visitar(page, "/avaliacao");
  await visitar(page, "/cookies");

  await contexto.close();
  return problemas.lista;
}

for (const tema of ["light", "dark"] as const) {
  for (const largura of [375, 1440]) {
    test(`console limpo · tema ${tema === "light" ? "claro" : "escuro"} · ${largura}px`, async ({
      browser,
    }) => {
      test.setTimeout(300_000);
      const problemas = await percorrer(browser, tema, largura);
      expect(problemas, problemas.join("\n")).toEqual([]);
    });
  }
}
