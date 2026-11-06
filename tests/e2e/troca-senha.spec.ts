import { expect, test } from "@playwright/test";
import { entrar } from "./ajuda";

test("troca de senha obrigatoria bloqueia o sistema ate ser feita", async ({ page }) => {
  await entrar(page, "troca@ifsp.edu.br", "senha-provisoria-e2e");
  await expect(page).toHaveURL(/\/configuracoes$/);
  await expect(page.getByRole("alert").filter({ hasText: "Troque a senha" })).toBeVisible();

  await page.goto("/cardapio");
  await expect(page).toHaveURL(/\/configuracoes$/);

  await page.getByLabel("Senha atual").fill("senha-provisoria-e2e");
  await page.getByLabel("Nova senha", { exact: true }).fill("12345678");
  await page.getByLabel("Confirmar nova senha").fill("12345678");
  await page.getByRole("button", { name: "Trocar senha" }).click();
  await expect(page.getByText("Essa senha é muito comum. Escolha outra.")).toBeVisible();

  await page.getByLabel("Senha atual").fill("senha-provisoria-e2e");
  await page.getByLabel("Nova senha", { exact: true }).fill("refeitorio bloco c");
  await page.getByLabel("Confirmar nova senha").fill("refeitorio bloco c");
  await page.getByRole("button", { name: "Trocar senha" }).click();
  await expect(page.getByRole("status")).toContainText("Senha alterada.");

  await page.goto("/cardapio");
  await expect(page).toHaveURL(/\/cardapio$/);
});
