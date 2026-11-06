import { expect, test } from "@playwright/test";
import { entrar } from "./ajuda";

test.describe("login e sessao", () => {
  test("rota protegida redireciona para /login", async ({ page }) => {
    for (const rota of ["/painel", "/cardapio", "/itens", "/"]) {
      await page.goto(rota);
      await expect(page).toHaveURL(/\/login$/);
    }
    await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
  });

  test("credenciais erradas mostram mensagem generica", async ({ page }) => {
    // E-mail inexistente e aleatorio para nao acumular falhas do usuario real.
    await entrar(page, `ninguem-${Date.now()}@ifsp.edu.br`, "errada");
    await expect(page.getByRole("alert").filter({ hasText: "E-mail ou senha" })).toHaveText(
      "E-mail ou senha incorretos.",
    );
    await expect(page).toHaveURL(/\/login$/);
  });

  test("entra com o usuario do seed (luiscae@ifsp.edu.br), chega ao painel e sai", async ({
    page,
    context,
  }) => {
    await entrar(page);
    await expect(page).toHaveURL(/\/painel$/);
    await expect(page.getByRole("heading", { level: 1, name: /, Luis$/ })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Seções" })).toBeVisible();

    const sessao = (await context.cookies()).find((c) => c.name === "sessao");
    expect(sessao).toBeDefined();
    expect(sessao?.httpOnly).toBe(true);
    expect(sessao?.sameSite).toBe("Lax");

    await page.getByRole("button", { name: "Conta de Luis" }).click();
    await page.getByRole("menuitem", { name: "Sair" }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect((await context.cookies()).find((c) => c.name === "sessao")).toBeUndefined();

    // Depois de sair, o painel volta a exigir login.
    await page.goto("/painel");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("com sessao ativa, /login leva ao painel", async ({ page }) => {
    await entrar(page);
    await expect(page).toHaveURL(/\/painel$/);
    await page.goto("/login");
    await expect(page).toHaveURL(/\/painel$/);
  });
});
