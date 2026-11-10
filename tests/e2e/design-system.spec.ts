import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { entrar } from "./ajuda";

test.describe("design system (/dev/ui)", () => {
  test.beforeEach(async ({ page }) => {
    // A vitrine tambem exige login.
    await entrar(page);
    await page.waitForURL(/\/painel$/);
    await page.goto("/dev/ui");
    await expect(page.getByRole("heading", { name: "Componentes" })).toBeVisible();
  });

  test("passa no axe, incluindo contraste AA sobre a foto", async ({ page }) => {
    const resultado = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(resultado.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });

  test("controle segmentado funciona pelo teclado", async ({ page }) => {
    const semana = page.getByRole("radio", { name: "Semana" });
    await semana.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Mês" })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("radio", { name: "Mês" })).toBeFocused();
  });

  test("seletor abre, pula opcao desabilitada e escolhe pelo teclado", async ({ page }) => {
    const botao = page.getByRole("button", { name: /Lanche de quarta/ });
    await botao.focus();
    await page.keyboard.press("ArrowDown");
    const lista = page.getByRole("listbox", { name: "Lanche de quarta" });
    await expect(lista).toBeVisible();
    await expect(page.getByRole("option", { name: /Pão com carne/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await expect(page.getByText("Usado na segunda (02/11)")).toBeVisible();
    // Enter na opcao desabilitada nao escolhe nada.
    await page.keyboard.press("Enter");
    await expect(lista).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(lista).toBeHidden();
    await expect(botao).toHaveAccessibleName("Lanche de quarta: Pão com frango");
    await expect(botao).toBeFocused();
  });

  test("interruptor alterna com espaco", async ({ page }) => {
    const sw = page.getByRole("switch", { name: "Permitir repetir biscoito" });
    await sw.focus();
    await page.keyboard.press("Space");
    await expect(sw).toHaveAttribute("aria-checked", "false");
  });

  test("modal prende o foco e fecha com Esc devolvendo o foco", async ({ page }) => {
    const abrir = page.getByRole("button", { name: "Abrir modal" });
    await abrir.focus();
    await page.keyboard.press("Enter");
    const dialogo = page.getByRole("dialog", { name: "Cancelar entrega" });
    await expect(dialogo).toBeVisible();
    for (let i = 0; i < 6; i++) await page.keyboard.press("Tab");
    expect(await dialogo.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialogo).toBeHidden();
    await expect(abrir).toBeFocused();
  });

  test("senha alterna entre mostrar e ocultar", async ({ page }) => {
    const campo = page.getByLabel("Senha", { exact: true });
    await expect(campo).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Mostrar senha" }).click();
    await expect(campo).toHaveAttribute("type", "text");
  });

  test("aviso aparece e e anunciado", async ({ page }) => {
    await page.getByRole("button", { name: "Aviso de sucesso" }).click();
    await expect(page.getByRole("status")).toContainText("Semana salva.");
  });
});
