import { expect, test } from "@playwright/test";
import { hojeNaEscola, somarDias } from "../../src/domain/datas";
import { entrar } from "./ajuda";

// v2: a aba Fornecedores virou Estoque. Fornecedores ficam no painel lateral do Estoque
// e no campo do recebimento (antes: tela propria com cobranca e PDF de 7 dias).
test("cadastra fornecedor no Estoque e registra um recebimento dele", async ({ page }) => {
  await entrar(page);
  await expect(page).toHaveURL(/\/painel$/);
  await page.goto("/fornecedores");
  await expect(page).toHaveURL(/\/estoque$/);

  const nome = `Padaria E2E ${Date.now()}`;
  await page.getByRole("button", { name: "Fornecedores" }).click();
  const painel = page.getByRole("dialog", { name: "Fornecedores" });
  await painel.getByLabel("Nome").fill(nome);
  await painel.getByLabel("CNPJ").fill("12.345.678/0001-90");
  await painel.getByRole("button", { name: "Cadastrar fornecedor" }).click();
  await expect(page.getByRole("status")).toContainText(`${nome} cadastrado.`);
  await expect(painel.getByText(nome, { exact: true })).toBeVisible();
  await painel.getByRole("button", { name: "Fechar" }).click();

  await page.getByRole("button", { name: "Registrar recebimento" }).click();
  const dialogo = page.getByRole("dialog", { name: "Registrar recebimento" });
  await dialogo.getByRole("button", { name: /^Fornecedor/ }).click();
  await page.getByRole("option", { name: nome }).click();
  await dialogo.getByLabel("Nota fiscal / documento").fill("NF 4455");
  await dialogo.getByRole("combobox", { name: "Produto 1" }).fill("carne");
  await dialogo.getByRole("option", { name: "Pão com carne" }).click();
  await dialogo.getByLabel("Quantidade").fill("120");
  await dialogo.getByLabel("Validade").fill(somarDias(hojeNaEscola(), 10));
  await dialogo.getByLabel("Custo unitário (R$)").fill("2,75");
  await expect(dialogo.getByTestId("total-recebimento")).toContainText("330,00");
  await dialogo.getByRole("button", { name: "Salvar recebimento" }).click();
  await expect(page.getByRole("status")).toContainText("Recebimento registrado: 120 Pão com carne");

  await page.getByRole("radio", { name: "Recebimentos" }).click();
  const linha = page.getByRole("row").filter({ hasText: nome });
  await expect(linha).toContainText("NF 4455");
  await expect(linha).toContainText("330,00");
});
