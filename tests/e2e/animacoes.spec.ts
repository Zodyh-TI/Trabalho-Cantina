import { expect, test, type Locator } from "@playwright/test";
import { entrar } from "./ajuda";

/** Transform calculado: "none" ou matriz identidade significam que nada se desloca. */
async function semDeslocamento(alvo: Locator) {
  const transform = await alvo.evaluate((el) => getComputedStyle(el).transform);
  expect(["none", "matrix(1, 0, 0, 1, 0, 0)"]).toContain(transform);
}

test.describe("prefers-reduced-motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("login e painel entram sem deslocamento nem escala", async ({ page }) => {
    await page.goto("/login");
    const card = page.locator("form").locator("xpath=ancestor::div[contains(@class,'glass')][1]");
    await expect(card).toBeVisible();
    await semDeslocamento(card);

    await entrar(page);
    await expect(page).toHaveURL(/\/painel$/);
    const primeiroCard = page.getByRole("article").first();
    await expect(primeiroCard).toBeVisible();
    // Logo apos aparecer, ainda durante o que seria a cascata de entrada.
    await semDeslocamento(primeiroCard);
    await semDeslocamento(page.locator("main#conteudo"));
  });
});

test("sem movimento reduzido, os cards do painel entram em cascata", async ({ page }) => {
  await entrar(page);
  await expect(page).toHaveURL(/\/painel$/);
  // Ao final da entrada, todos assentam na posicao final.
  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(4);
  await page.waitForTimeout(500);
  for (const card of await cards.all()) await semDeslocamento(card);
});
