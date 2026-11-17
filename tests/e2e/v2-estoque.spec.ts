import { expect, test, type Page } from "@playwright/test";
import { hojeNaEscola, somarDias } from "../../src/domain/datas";
import { entrar } from "./ajuda";

/** Saldo de um produto na tabela de saldo. */
async function saldoDe(page: Page, produto: string): Promise<number> {
  const linha = page
    .getByTestId("tabela-saldo")
    .getByRole("row", { name: `Abrir ${produto}`, exact: true });
  const texto = (await linha.locator("td").nth(2).textContent()) ?? "0";
  return Number(texto.replace(/\D/g, "")) || 0;
}

test("estoque: recebimento, saldo, projecao tracejada, alertas e baixa ao marcar entrega", async ({
  page,
}) => {
  await entrar(page);
  await expect(page).toHaveURL(/\/painel$/);

  // Entrega de hoje (do seed), para conferir a baixa depois.
  const cardHoje = page.getByRole("article").filter({ hasText: "Entrega de hoje" });
  const marcar = page.getByRole("button", { name: "Marcar como entregue" });
  const temEntregaHoje = await marcar.isVisible();
  const bebidaHoje = temEntregaHoje
    ? ((await cardHoje.locator("p").nth(1).textContent()) ?? "").trim()
    : "";

  // A aba antiga redireciona.
  await page.goto("/fornecedores");
  await expect(page).toHaveURL(/\/estoque$/);
  await expect(page.getByRole("heading", { level: 1, name: "Estoque" })).toBeVisible();

  // Alerta de validade do seed: lote 2231 de Suco de uva vence em 5 dias.
  await expect(page.getByTestId("alerta-validade").first()).toContainText(
    "Suco de uva (lote 2231)",
  );

  // Registrar 500 sucos de laranja.
  const antes = await saldoDe(page, "Suco de laranja");
  await page.getByRole("button", { name: "Registrar recebimento" }).click();
  const dialogo = page.getByRole("dialog", { name: "Registrar recebimento" });
  await dialogo.getByRole("combobox", { name: "Produto 1" }).fill("laranja");
  await dialogo.getByRole("option", { name: "Suco de laranja" }).click();
  await dialogo.getByLabel("Quantidade").fill("500");
  await dialogo.getByLabel("Validade").fill(somarDias(hojeNaEscola(), 120));
  await dialogo.getByLabel("Custo unitário (R$)").fill("1,50");
  await expect(dialogo.getByTestId("total-recebimento")).toContainText("750,00");
  await dialogo.getByRole("button", { name: "Salvar recebimento" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Recebimento registrado: 500 Suco de laranja",
  );
  await expect.poll(() => saldoDe(page, "Suco de laranja")).toBe(antes + 500);

  // Grafico: linha tracejada de projecao e marca do recebimento de hoje.
  await expect(page.getByTestId("linha-projecao").first()).toHaveAttribute("d", /M/);
  await expect(page.getByTestId("marca-recebimento").first()).toBeVisible();

  // Filtros na URL.
  await page.getByRole("radio", { name: "Por categoria" }).click();
  await expect(page).toHaveURL(/modo=categoria/);
  await page.getByRole("radio", { name: "Por produto" }).click();
  await expect(page).toHaveURL(/modo=produto&itens=/);

  // Aviso de reposicao (ruptura a 30 dias ou menos): marcar como solicitado tira o aviso.
  const reposicao = page.getByTestId("alerta-reposicao").first();
  await expect(reposicao).toContainText("Solicitar reposição de");
  await expect(reposicao).toContainText("Sugestão de pedido:");
  const titulo = (await reposicao.locator("strong").textContent()) ?? "";
  const produto = titulo.trim().replace("Solicitar reposição de ", "").replace(/\.$/, "");
  // Ruptura a 7 dias ou menos e aviso critico: continua visivel mesmo depois de solicitado.
  const dias = Number(((await reposicao.textContent()) ?? "").match(/\((\d+) dias?\)/)?.[1]);
  await reposicao.getByRole("button", { name: "Marcar como solicitado" }).click();
  await expect(page.getByRole("status")).toContainText("marcada como solicitada");
  const alertaDoProduto = page
    .getByTestId("alerta-reposicao")
    .filter({ hasText: `Solicitar reposição de ${produto}.` });
  if (dias > 7) {
    await expect(alertaDoProduto).toHaveCount(0);
    await expect(
      page.getByTestId("tabela-saldo").getByRole("row", { name: `Abrir ${produto}`, exact: true }),
    ).toContainText("Solicitado");
  } else {
    await expect(alertaDoProduto).toHaveCount(1);
  }

  // Marcar a entrega de hoje baixa a bebida do estoque.
  if (temEntregaHoje && bebidaHoje) {
    const saldoBebida = await saldoDe(page, bebidaHoje);
    await page.goto("/painel");
    await page.getByRole("button", { name: "Marcar como entregue" }).click();
    await expect(page.getByRole("status")).toContainText("Entrega de hoje marcada como entregue.");
    await page.goto("/estoque");
    await expect.poll(() => saldoDe(page, bebidaHoje)).toBe(saldoBebida - 300);
    await page.getByRole("radio", { name: "Movimentações" }).click();
    await expect(page.getByRole("cell", { name: "Saída (entrega)" }).first()).toBeVisible();
  } else {
    test.info().annotations.push({ type: "aviso", description: "Hoje não tem entrega planejada." });
  }
});
