import { expect, test } from "@playwright/test";
import { entrar } from "./ajuda";

test.describe("login e sessao", () => {
  test("rota protegida redireciona para /login", async ({ page }) => {
    for (const rota of [
      "/painel",
      "/cardapio",
      "/itens",
      "/calendario",
      "/configuracoes",
      "/",
      "/dev/ui",
      "/nao-existe",
    ]) {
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

  test("5 falhas seguidas pedem espera com contagem regressiva", async ({ page }) => {
    const email = `bloqueio-${Date.now()}@ifsp.edu.br`;
    await page.goto("/login");
    const alerta = page.getByRole("alert").filter({ hasText: /E-mail ou senha|Muitas/ });
    const botao = page.getByRole("button", { name: /Entrar|Aguarde/ });
    for (let i = 0; i < 5; i++) {
      await page.getByLabel("E-mail").fill(email);
      await page.getByLabel("Senha", { exact: true }).fill("errada");
      await botao.click();
      await expect(alerta).toBeVisible();
      await expect(botao).not.toHaveAttribute("aria-busy", "true");
    }
    await expect(alerta).toContainText(/^Muitas tentativas\. Tente novamente em 1[45]:\d{2}/);
    await expect(page.getByRole("button", { name: /Aguarde 1[45]:\d{2}/ })).toBeDisabled();
  });
});

test.describe("404", () => {
  test("logado, rota inexistente mostra a pagina 404 com volta ao painel", async ({ page }) => {
    await entrar(page);
    await expect(page).toHaveURL(/\/painel$/);
    const resposta = await page.goto("/rota-que-nao-existe");
    expect(resposta?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
    await page.getByRole("link", { name: "Voltar ao painel" }).click();
    await expect(page).toHaveURL(/\/painel$/);
  });
});
