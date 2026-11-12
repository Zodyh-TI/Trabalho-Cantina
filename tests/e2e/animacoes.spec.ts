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
    const card = page
      .locator("form")
      .locator("xpath=ancestor::div[contains(@class,'entrada-login')][1]");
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

test("troca de aba usa a transicao de fluxo de 2s na direcao da aba", async ({ page }) => {
  await entrar(page);
  await expect(page).toHaveURL(/\/painel$/);
  await page.waitForTimeout(1500);
  // Registra as animacoes das pseudo-camadas da View Transition assim que comecam.
  await page.evaluate(() => {
    const w = window as unknown as { fluxo: Array<{ pseudo: string; duracao: number }> };
    w.fluxo = [];
    const original = document.startViewTransition.bind(document);
    document.startViewTransition = ((arg: Parameters<typeof original>[0]) => {
      const vt = original(arg);
      vt.ready.then(() => {
        for (const a of document.getAnimations()) {
          const efeito = a.effect as KeyframeEffect | null;
          if (!efeito?.pseudoElement?.startsWith("::view-transition")) continue;
          const tempo = efeito.getComputedTiming();
          w.fluxo.push({
            pseudo: efeito.pseudoElement,
            duracao: Number(tempo.delay ?? 0) + Number(tempo.duration ?? 0),
          });
        }
      });
      return vt;
    }) as typeof document.startViewTransition;
  });

  await page
    .getByRole("navigation", { name: "Seções" })
    .getByRole("link", { name: "Cardápio" })
    .click();
  await expect(page).toHaveURL(/\/cardapio$/);
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { fluxo: unknown[] }).fluxo.length))
    .toBeGreaterThan(0);
  const fluxo = await page.evaluate(
    () => (window as unknown as { fluxo: Array<{ pseudo: string; duracao: number }> }).fluxo,
  );
  const maior = (prefixo: string) =>
    Math.max(...fluxo.filter((f) => f.pseudo.startsWith(prefixo)).map((f) => f.duracao));
  // A pagina nova termina de assentar em 2s; a antiga sai antes.
  expect(maior("::view-transition-new")).toBe(2000);
  expect(maior("::view-transition-old")).toBeGreaterThan(0);
  expect(maior("::view-transition-old")).toBeLessThan(2000);
});
