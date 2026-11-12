import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { entrar } from "./ajuda";

async function semViolacoes(page: Page) {
  // Espera as entradas animadas terminarem antes de medir contraste.
  await page.waitForTimeout(1200);
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(
    r.violations.map(
      (v) =>
        `${new URL(page.url()).pathname} ${v.id}: ${v.nodes.map((n) => `${n.target.join(" ")} (${n.any[0]?.data ? JSON.stringify(n.any[0].data) : ""})`).join(" | ")}`,
    ),
  ).toEqual([]);
}

test.describe("Liquid Glass", () => {
  test("no Chromium a refracao fica ativa com filtro SVG por instancia", async ({ page }) => {
    await entrar(page);
    await page.waitForURL(/\/painel$/);
    await page.goto("/dev/ui");
    const comRefracao = page.locator('[data-refracao="sim"]').first();
    await expect(comRefracao).toHaveClass(/lg-refraction/);
    await expect(comRefracao.locator("feDisplacementMap")).toHaveAttribute("xChannelSelector", "R");
    const filtro = await comRefracao
      .locator(".lg-refracao")
      .evaluate((el) => getComputedStyle(el).backdropFilter);
    expect(filtro).toContain("url(");
    // O fallback nao recebe a classe de refracao e mantem o centro limpo (6px).
    const fallback = page.locator('[data-refracao="nao"]').first();
    await expect(fallback).not.toHaveClass(/lg-refraction/);
    const desfoque = await fallback
      .locator(".lg-refracao")
      .evaluate((el) => getComputedStyle(el).backdropFilter);
    expect(desfoque).toContain("blur(6px)");
  });

  test("barra, dock e botoes redondos usam LiquidGlass", async ({ page }) => {
    await entrar(page);
    await page.waitForURL(/\/painel$/);
    await expect(page.getByRole("navigation", { name: "Seções" })).toHaveClass(/lg-regular/);
    await expect(page.getByRole("button", { name: /^Buscar/ })).toHaveClass(/lg-clear/);
    await expect(page.locator("nav[aria-label='Navegação rápida'] .lg").first()).toBeVisible();
  });
});

test.describe("tema", () => {
  test("botao da barra alterna o tema e o servidor ja devolve o HTML com ele", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await entrar(page);
    await page.waitForURL(/\/painel$/);
    await page.getByRole("button", { name: "Usar tema claro" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    // Recarrega: o atributo vem do servidor (sem piscar).
    const resposta = await page.request.get("/painel");
    expect(await resposta.text()).toContain('data-theme="light"');
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await semViolacoes(page);

    // Configuracoes: volta para Sistema (sem atributo, segue o aparelho).
    await page.goto("/configuracoes");
    await page.getByRole("radio", { name: "Sistema" }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
    await page.reload();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
  });

  for (const esquema of ["light", "dark"] as const) {
    test.setTimeout(120_000);
    test(`contraste AA no tema ${esquema === "light" ? "claro" : "escuro"}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: esquema });
      await entrar(page);
      await page.waitForURL(/\/painel$/);
      await semViolacoes(page);
      for (const rota of [
        "/configuracoes",
        "/estoque",
        "/cardapio",
        "/ocorrencias",
        "/itens",
        "/calendario",
      ]) {
        await page.goto(rota);
        await semViolacoes(page);
      }
      // Avaliacao publica, sem login.
      const anonimo = await page
        .context()
        .browser()!
        .newContext({
          colorScheme: esquema,
          storageState: { cookies: [], origins: [] },
        });
      const publica = await anonimo.newPage();
      await publica.goto("/avaliacao");
      await semViolacoes(publica);
      await anonimo.close();
    });
  }
});
