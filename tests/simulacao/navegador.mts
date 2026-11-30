// Pessoas de verdade, em navegadores de verdade, ao mesmo tempo: equipe (admins e
// operadores, no computador e no celular) navegando, abrindo modais, gerando e salvando o
// cardapio, registrando entrega e recebimento, clicando em botoes ao acaso, dando clique
// duplo, voltando e recarregando; alunos avaliando pelo celular (alguns com pressa, outros
// com prontuario errado); e um "curioso" tentando senhas e enderecos proibidos.
// Coleta: erros de console, excecoes de pagina, respostas 5xx, telas de erro e toasts de
// erro interno. Uso: npx tsx tests/simulacao/navegador.mts
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, devices, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { ADMIN, BASE, OPERADOR, OPERADOR2 } from "./comum";

const SEGUNDOS = Number(process.env.SIM_SEGUNDOS ?? 150);
const EQUIPE = Number(process.env.SIM_EQUIPE ?? 8);
const ALUNOS = Number(process.env.SIM_ALUNOS ?? 24);
const fim = Date.now() + SEGUNDOS * 1000;
const sortear = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Problema {
  agente: string;
  tipo: string;
  url: string;
  detalhe: string;
}
const problemas: Problema[] = [];
const contagem: Record<string, number> = {};
const contar = (k: string) => (contagem[k] = (contagem[k] ?? 0) + 1);

/** Ignora o que e esperado: navegacao interrompida pelo proprio usuario. */
function ruidoEsperado(texto: string) {
  return /ERR_ABORTED|net::ERR_FAILED.*_rsc|Failed to fetch RSC payload|NS_BINDING_ABORTED|aborted/i.test(
    texto,
  );
}

function vigiar(page: Page, agente: string) {
  page.on("console", (m) => {
    if (m.type() === "error" && !ruidoEsperado(m.text()))
      problemas.push({ agente, tipo: "console", url: page.url(), detalhe: m.text().slice(0, 300) });
  });
  page.on("pageerror", (e) =>
    problemas.push({ agente, tipo: "excecao", url: page.url(), detalhe: e.message.slice(0, 300) }),
  );
  page.on("response", (r) => {
    if (r.status() >= 500)
      problemas.push({
        agente,
        tipo: `http ${r.status()}`,
        url: r.url(),
        detalhe: r.request().method(),
      });
  });
}

async function telaDeErro(page: Page, agente: string) {
  const textos = [
    "Não foi possível carregar",
    "Não foi possível concluir",
    "Application error",
    "Internal Server Error",
  ];
  for (const t of textos) {
    if (
      await page
        .getByText(t, { exact: false })
        .first()
        .isVisible()
        .catch(() => false)
    )
      problemas.push({ agente, tipo: "tela de erro", url: page.url(), detalhe: t });
  }
}

async function novoContexto(browser: Browser, celular: boolean): Promise<BrowserContext> {
  const ctx = await browser.newContext({
    ...(celular ? devices["iPhone 13"] : { viewport: { width: 1440, height: 900 } }),
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    baseURL: BASE,
  });
  // Escolha de cookies ja feita (o banner e testado nos E2E).
  const valor = encodeURIComponent(
    JSON.stringify({
      versao: 1,
      data: new Date().toISOString(),
      categorias: { funcional: true, analitico: false },
    }),
  );
  await ctx.addCookies([{ name: "consentimento", value: valor, url: BASE }]);
  return ctx;
}

async function entrar(page: Page, conta: { email: string; senha: string }) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(conta.email);
  await page.getByLabel("Senha", { exact: true }).fill(conta.senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(/\/(painel|configuracoes)/, { timeout: 30_000 });
}

const SECOES = [
  "Painel",
  "Cardápio",
  "Itens",
  "Estoque",
  "Ocorrências",
  "Calendário",
  "Configurações",
];
const PROIBIDOS =
  /Sair|Desativar|Ativar|nova senha|Limpar lista|Excluir|Estornar|Descartar|Remover|Importar|Trocar senha|Alterar senha|Preferências de cookies|Recusar|Aceitar/i;

/** Uma acao "humana" ao acaso. Devolve o nome para a contagem. */
async function passoEquipe(page: Page, agente: string, admin: boolean): Promise<string> {
  const sorte = Math.random();
  if (sorte < 0.3) {
    const s = sortear(SECOES);
    await page.getByRole("link", { name: s, exact: true }).first().click({ timeout: 8000 });
    await page.waitForLoadState("domcontentloaded");
    await esperar(2300); // transicao de 2 s entre abas
    return `abrir ${s}`;
  }
  if (sorte < 0.38) {
    await sortear([() => page.goBack(), () => page.goForward(), () => page.reload()])();
    return "voltar/avancar/recarregar";
  }
  if (sorte < 0.48 && page.url().includes("/cardapio")) {
    const gerar = page.getByRole("button", { name: /^Gerar (mês|semana)$/ });
    if (
      await gerar
        .first()
        .isEnabled()
        .catch(() => false)
    ) {
      await gerar.first().click();
      await esperar(400);
      const salvar = page.getByRole("button", { name: /^Salvar (mês|semana)$/ });
      if (
        Math.random() < 0.6 &&
        (await salvar
          .first()
          .isEnabled()
          .catch(() => false))
      ) {
        // Clique duplo de proposito: gente apressada.
        await salvar.first().dblclick();
        await esperar(1500);
        return "gerar e salvar cardapio (clique duplo)";
      }
      return "gerar cardapio";
    }
  }
  if (sorte < 0.56 && (page.url().includes("/cardapio") || page.url().includes("/estoque"))) {
    const botao = page
      .getByRole("button", { name: /^(Registrar entrega|Corrigir quantidade)$/ })
      .first();
    if (await botao.isVisible().catch(() => false)) {
      await botao.click();
      const d = page.getByRole("dialog");
      await d.waitFor({ timeout: 5000 });
      const campo = d.getByLabel(/^(Lanches|Biscoitos) entregues$/);
      await campo.fill(String(200 + Math.floor(Math.random() * 100)));
      const motivo = d.getByLabel("Motivo da correção");
      if (await motivo.isVisible().catch(() => false)) await motivo.fill("Contagem da simulacao");
      await d.getByRole("button", { name: /Confirmar entrega|Salvar correção/ }).dblclick();
      await esperar(1500);
      await page.keyboard.press("Escape");
      return "registrar entrega (clique duplo)";
    }
  }
  if (sorte < 0.62 && page.url().includes("/estoque")) {
    const b = page.getByRole("button", { name: "Registrar recebimento" }).first();
    if (await b.isVisible().catch(() => false)) {
      await b.click();
      const d = page.getByRole("dialog");
      await d.waitFor({ timeout: 5000 });
      // Pessoa desiste no meio, ou tenta salvar vazio.
      if (Math.random() < 0.5)
        await d
          .getByRole("button", { name: "Salvar recebimento" })
          .click()
          .catch(() => undefined);
      await esperar(500);
      await page.keyboard.press("Escape");
      return "recebimento (vazio/desistiu)";
    }
  }
  if (sorte < 0.72) {
    // Digita bobagem no primeiro campo de texto visivel e aperta Enter.
    const campos = page.locator(
      "main input[type=text]:visible, main input[type=search]:visible, main input:not([type]):visible, main textarea:visible",
    );
    const n = await campos.count();
    if (n > 0) {
      const c = campos.nth(Math.floor(Math.random() * n));
      await c.fill(
        sortear([
          "",
          "  ",
          "<b>oi</b>",
          "'; drop table x;--",
          "ç".repeat(300),
          "12/34/5678",
          "-5",
          "9".repeat(20),
        ]),
        { timeout: 3000 },
      );
      await c.press("Enter").catch(() => undefined);
      await esperar(600);
      await page.keyboard.press("Escape");
      return "digitar bobagem";
    }
  }
  // Clica num botao qualquer visivel (macaco), menos os destrutivos/de saida.
  const botoes = page.locator(
    "main button:visible, main [role=radio]:visible, main [role=tab]:visible",
  );
  const n = await botoes.count();
  if (n === 0) return "nada";
  for (let tent = 0; tent < 5; tent++) {
    const b = botoes.nth(Math.floor(Math.random() * n));
    const rotulo = (
      (await b.getAttribute("aria-label").catch(() => null)) ??
      (await b.innerText().catch(() => "")) ??
      ""
    ).trim();
    if (PROIBIDOS.test(rotulo) || (!admin && /Salvar configura/i.test(rotulo))) continue;
    if (!(await b.isEnabled().catch(() => false))) continue;
    await b.click({ timeout: 3000 }).catch(() => undefined);
    await esperar(700);
    if (Math.random() < 0.7) await page.keyboard.press("Escape");
    return "clique ao acaso";
  }
  return "nada";
}

async function agenteEquipe(browser: Browser, i: number) {
  const conta = [ADMIN, OPERADOR, OPERADOR2][i % 3];
  const admin = conta === ADMIN;
  const celular = i % 4 === 3;
  const nome = `${admin ? "admin" : "operador"}${i}${celular ? "-celular" : ""}`;
  const ctx = await novoContexto(browser, celular);
  const page = await ctx.newPage();
  vigiar(page, nome);
  try {
    await entrar(page, conta);
    contar("login pela tela");
    while (Date.now() < fim) {
      try {
        contar(await passoEquipe(page, nome, admin));
        await telaDeErro(page, nome);
      } catch (e) {
        contar("passo interrompido (timeout de seletor)");
        if (!page.url().startsWith(BASE)) await page.goto("/painel");
        void e;
      }
      await esperar(300 + Math.random() * 1200);
    }
    // Sai pelo menu da conta, como uma pessoa.
    await page.goto("/painel");
  } catch (e) {
    problemas.push({
      agente: nome,
      tipo: "agente parou",
      url: page.url(),
      detalhe: e instanceof Error ? e.message.split("\n")[0] : String(e),
    });
  } finally {
    await ctx.close();
  }
}

async function agenteAluno(browser: Browser, i: number) {
  await esperar(Math.random() * Math.min(SEGUNDOS * 600, 60_000));
  const ctx = await novoContexto(browser, true);
  const page = await ctx.newPage();
  const nome = `aluno${i}`;
  vigiar(page, nome);
  try {
    await page.goto("/avaliacao");
    if ((await page.getByTestId("lanche-avaliado").count()) === 0) {
      contar("aluno: nada para avaliar");
      return;
    }
    const perfil = sortear([
      "normal",
      "normal",
      "normal",
      "apressado",
      "prontuario errado",
      "clique duplo",
      "honesto repetido",
    ]);
    const prontuario =
      perfil === "prontuario errado"
        ? sortear(["123", "cj30", "ABCDEFGHI", ""])
        : `SP${String(1000000 + Math.floor(Math.random() * 8999999))}`;
    await page.getByLabel("Prontuário").fill(prontuario);
    await page
      .getByRole("radio", { name: new RegExp(`^${1 + Math.floor(Math.random() * 5)} de 5`) })
      .click();
    if (Math.random() < 0.4)
      await page
        .getByLabel(/Comentário/i)
        .fill(sortear(["Estava frio", "Gostei", "<script>alert(1)</script>", "x".repeat(600)]))
        .catch(() => undefined);
    if (perfil !== "apressado") await esperar(3200 + Math.random() * 3000);
    const enviar = page.getByRole("button", { name: "Enviar avaliação" });
    if (perfil === "clique duplo") await enviar.dblclick();
    else await enviar.click();
    const resposta = page.getByText(
      /Avaliação enviada|Espere alguns segundos|Prontuário inválido|já enviou uma avaliação|Muitos envios|Comentário com até/,
    );
    await resposta.first().waitFor({ timeout: 15_000 });
    contar(`aluno ${perfil}: ${(await resposta.first().innerText()).slice(0, 40)}`);
    if (perfil === "honesto repetido") {
      await page.goto("/avaliacao");
      await page.getByLabel("Prontuário").fill(prontuario);
      await page.getByRole("radio", { name: /^3 de 5/ }).click();
      await esperar(3300);
      await page.getByRole("button", { name: "Enviar avaliação" }).click();
      await page
        .getByText(/já enviou uma avaliação|Avaliação enviada/)
        .first()
        .waitFor({ timeout: 15_000 });
      contar(
        `aluno repetiu: ${(
          await page
            .getByText(/já enviou uma avaliação|Avaliação enviada/)
            .first()
            .innerText()
        ).slice(0, 40)}`,
      );
    }
    await telaDeErro(page, nome);
  } catch (e) {
    problemas.push({
      agente: nome,
      tipo: "agente parou",
      url: page.url(),
      detalhe: e instanceof Error ? e.message.split("\n")[0] : String(e),
    });
  } finally {
    await ctx.close();
  }
}

async function agenteCurioso(browser: Browser) {
  const ctx = await novoContexto(browser, false);
  const page = await ctx.newPage();
  vigiar(page, "curioso");
  try {
    for (const r of [
      "/painel",
      "/configuracoes/usuarios",
      "/dev/ui",
      "/api/relatorios/avaliacoes",
      "/xyz",
    ]) {
      await page.goto(r);
      contar(`curioso abriu ${r} -> ${new URL(page.url()).pathname}`);
    }
    await page.goto("/login");
    for (let i = 0; i < 6; i++) {
      await page.getByLabel("E-mail").fill("diretoria@ifsp.edu.br");
      await page.getByLabel("Senha", { exact: true }).fill(`chute${i}`);
      // No bloqueio o botao muda de texto (contagem regressiva): busca pelo tipo.
      const b = page.locator("form button[type=submit]").first();
      if (!(await b.isEnabled({ timeout: 5000 }))) {
        contar("curioso: botao Entrar desligado no bloqueio");
        break;
      }
      await b.click();
      await esperar(900);
    }
    const msg = await page
      .getByText(/Muitas tentativas|incorretos/)
      .first()
      .innerText()
      .catch(() => "");
    contar(`curioso: ${msg.slice(0, 40)}`);
  } catch (e) {
    problemas.push({
      agente: "curioso",
      tipo: "agente parou",
      url: page.url(),
      detalhe: e instanceof Error ? e.message.split("\n")[0] : String(e),
    });
  } finally {
    await ctx.close();
  }
}

const browser = await chromium.launch();
const inicio = Date.now();
await Promise.all([
  ...Array.from({ length: EQUIPE }, (_, i) => agenteEquipe(browser, i)),
  ...Array.from({ length: ALUNOS }, (_, i) => agenteAluno(browser, i)),
  agenteCurioso(browser),
]);
await browser.close();

// Agrupa problemas iguais.
const grupos = new Map<string, { n: number; exemplo: Problema }>();
for (const p of problemas) {
  const chave = `${p.tipo}|${p.detalhe.replace(/[0-9a-f]{8,}/g, "#").slice(0, 120)}`;
  const g = grupos.get(chave);
  if (g) g.n++;
  else grupos.set(chave, { n: 1, exemplo: p });
}
const resumo = {
  segundos: Math.round((Date.now() - inicio) / 1000),
  equipe: EQUIPE,
  alunos: ALUNOS,
  acoes: Object.values(contagem).reduce((a, b) => a + b, 0),
  problemas: problemas.length,
  grupos: [...grupos.values()].map((g) => ({ vezes: g.n, ...g.exemplo })),
  contagem: Object.fromEntries(Object.entries(contagem).sort((a, b) => b[1] - a[1])),
};
console.log(JSON.stringify(resumo, null, 2));
mkdirSync("tests/simulacao/resultados", { recursive: true });
writeFileSync(
  `tests/simulacao/resultados/navegador-${process.env.SIM_RODADA ?? "atual"}.json`,
  JSON.stringify(resumo, null, 2),
);
process.exitCode = problemas.length ? 1 : 0;
