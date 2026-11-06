import { expect, test, type BrowserContext } from "@playwright/test";
import { entrar } from "./ajuda";

// Navegador limpo: sem escolha de cookies.
test.use({ storageState: { cookies: [], origins: [] } });

const nomes = async (context: BrowserContext) => (await context.cookies()).map((c) => c.name);

test("nenhum cookie opcional antes da escolha; recusar e respeitado apos recarregar", async ({
  page,
  context,
}) => {
  await page.goto("/login");
  const banner = page.getByRole("region", { name: "Aviso de cookies" });
  await expect(banner).toBeVisible();
  const botoes = banner.getByRole("button");
  await expect(botoes).toHaveText(["Aceitar todos", "Recusar opcionais", "Personalizar"]);

  // Os tres botoes tem o mesmo peso visual.
  const estilos = await botoes.evaluateAll((els) =>
    els.map((el) => {
      const s = getComputedStyle(el);
      return [s.backgroundColor, s.color, s.fontWeight, s.height].join("|");
    }),
  );
  expect(new Set(estilos).size).toBe(1);

  expect(await nomes(context)).not.toContain("consentimento");
  expect(
    (await nomes(context)).filter((n) => n === "preferencias" || n.startsWith("analytics_")),
  ).toEqual([]);

  // Ate o login e o uso do painel nao gravam nada opcional antes da escolha.
  await entrar(page);
  await expect(page).toHaveURL(/\/painel$/);
  await page.getByRole("radio", { name: "Mês" }).click();
  expect(await nomes(context)).not.toContain("preferencias");

  await page.getByRole("button", { name: "Recusar opcionais" }).click();
  await expect(banner).toBeHidden();
  const consentimento = (await context.cookies()).find((c) => c.name === "consentimento");
  expect(JSON.parse(decodeURIComponent(consentimento!.value))).toMatchObject({
    versao: 1,
    categorias: { funcional: false, analitico: false },
  });

  await page.reload();
  await page.waitForTimeout(900);
  await expect(banner).toBeHidden();
  await page.getByRole("radio", { name: "Mês" }).click();
  expect(await nomes(context)).not.toContain("preferencias");
  // Sem cookie funcional, a visao nao e lembrada.
  await page.reload();
  await expect(page.getByRole("radio", { name: "Semana" })).toHaveAttribute("aria-checked", "true");
});

test("personalizar: aceitar funcionais lembra a visao; revogar apaga o cookie", async ({
  page,
  context,
}) => {
  await entrar(page);
  await expect(page).toHaveURL(/\/painel$/);
  const banner = page.getByRole("region", { name: "Aviso de cookies" });
  await banner.getByRole("button", { name: "Personalizar" }).click();

  const dialogo = page.getByRole("dialog", { name: "Preferências de cookies" });
  const funcionais = dialogo.getByRole("switch", { name: "Funcionais" });
  await expect(funcionais).toHaveAttribute("aria-checked", "false");
  await expect(dialogo.getByRole("switch", { name: "Analíticos" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await funcionais.click();
  await dialogo.getByRole("button", { name: "Salvar preferências" }).click();
  await expect(dialogo).toBeHidden();

  await page.getByRole("radio", { name: "Mês" }).click();
  expect(await nomes(context)).toContain("preferencias");
  await page.reload();
  await expect(page.getByRole("radio", { name: "Mês" })).toHaveAttribute("aria-checked", "true");

  // Revogar pelo link do rodape.
  await page.getByRole("button", { name: "Preferências de cookies" }).click();
  await dialogo.getByRole("switch", { name: "Funcionais" }).click();
  await dialogo.getByRole("button", { name: "Salvar preferências" }).click();
  expect(await nomes(context)).not.toContain("preferencias");
});

test("pagina /cookies e publica e lista os cookies", async ({ page }) => {
  await page.goto("/cookies");
  await expect(page.getByRole("heading", { name: "Política de cookies" })).toBeVisible();
  for (const nome of ["__Host-sessao", "csrf", "consentimento", "preferencias", "analytics_*"]) {
    await expect(page.getByRole("cell", { name: nome })).toBeVisible();
  }
  await page.getByRole("main").getByRole("button", { name: "Preferências de cookies" }).click();
  await expect(page.getByRole("dialog", { name: "Preferências de cookies" })).toBeVisible();
});
