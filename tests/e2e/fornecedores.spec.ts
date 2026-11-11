import { expect, test } from "@playwright/test";
import { entrar } from "./ajuda";

test("cadastra fornecedor, registra cobranca e baixa o PDF dos ultimos 7 dias", async ({
  page,
}) => {
  await entrar(page);
  await expect(page).toHaveURL(/\/painel$/);
  await page.goto("/fornecedores");
  await expect(page.getByRole("heading", { level: 1, name: "Fornecedores" })).toBeVisible();

  const nome = `Padaria E2E ${Date.now()}`;
  await page.getByRole("button", { name: "Novo fornecedor" }).first().click();
  const dialogo = page.getByRole("dialog", { name: "Novo fornecedor" });
  await dialogo.getByLabel("Nome").fill(nome);
  await dialogo.getByLabel("CNPJ").fill("12.345.678/0001-90");
  await dialogo.getByRole("button", { name: "Cadastrar" }).click();
  await expect(dialogo).toBeHidden();

  await page.getByRole("button", { name: /^Fornecedor:/ }).click();
  await page.getByRole("option", { name: nome }).click();
  await page.getByRole("button", { name: /^Item:/ }).click();
  await page.getByRole("option", { name: /Pão com carne/ }).click();
  await page.getByLabel("Quantidade").fill("120");
  await page.getByLabel("Preço unitário (R$)").fill("2,75");
  await expect(page.getByText("R$ 330,00").first()).toBeVisible();
  await page.getByRole("button", { name: "Registrar cobrança" }).click();

  const linha = page.getByRole("row").filter({ hasText: nome });
  await expect(linha).toContainText("R$ 330,00");

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Gerar PDF (7 dias)" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^relatorio-fornecedores-.*\.pdf$/);
  const caminho = await download.path();
  const { readFileSync } = await import("node:fs");
  expect(readFileSync(caminho).subarray(0, 5).toString()).toBe("%PDF-");
});

test("o relatorio exige login", async ({ request }) => {
  const resposta = await request.get("/fornecedores/relatorio", { maxRedirects: 0 });
  expect([302, 307, 401]).toContain(resposta.status());
});
