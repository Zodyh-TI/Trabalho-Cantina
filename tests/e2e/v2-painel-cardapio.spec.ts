import { expect, test } from "@playwright/test";
import { ultimoDiaLetivoAntes } from "../../src/domain/ano-letivo";
import { formatarDiaMes, hojeNaEscola, somarDias } from "../../src/domain/datas";
import { FERIADOS } from "../../src/domain/feriados";
import { entrar } from "./ajuda";

const calendarioSeed = Object.fromEntries(Object.keys(FERIADOS).map((d) => [d, false]));

test("painel: ultima entrega e do dia letivo anterior, dias letivos e resumo do mes", async ({
  page,
}) => {
  const hoje = hojeNaEscola();
  // O dia letivo anterior (numa segunda-feira, a sexta), pelo mesmo dominio do servidor.
  const anterior = ultimoDiaLetivoAntes(hoje, calendarioSeed, somarDias(hoje, -40))!;
  await entrar(page);
  await expect(page).toHaveURL(/\/painel$/);

  const ultima = page.getByRole("article").filter({ hasText: "Última entrega" });
  await expect(ultima.getByTestId("ultima-entrega")).toContainText(formatarDiaMes(anterior));
  await expect(page.getByTestId("dias-letivos")).toContainText("de 200");
  await expect(page.getByRole("article").filter({ hasText: "Alertas de estoque" })).toBeVisible();

  // v3: o grafico de gastos virou o card "Resumo do mes", sem grafico.
  await expect(page.getByRole("heading", { name: "Resumo do mês" })).toBeVisible();
  await expect(page.getByTestId("gasto-mes")).toContainText("R$");
  for (const c of ["lanche", "bebida", "biscoito"]) {
    await expect(page.getByTestId(`gasto-${c}`)).toContainText(/R\$.*%/);
  }
  await expect(page.getByTestId("entregas-mes")).toContainText(/\d+ de \d+ entregas/);
  await expect(page.getByTestId("custo-aluno")).toBeVisible();
  await expect(page.getByTestId("diferenca-mes")).toContainText("unidades");
  await expect(page.getByRole("radio", { name: "Compras" })).toHaveCount(0);
  await expect(page.locator('[data-testid^="barra-"]')).toHaveCount(0);
});

test("cardapio: visao Mes por padrao; gera um mes inteiro valido em um clique e salva", async ({
  page,
}) => {
  await entrar(page);
  await expect(page).toHaveURL(/\/painel$/);
  await page.goto("/cardapio");
  await expect(page.getByRole("radio", { name: "Mês" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("semana-1")).toBeVisible();

  // Dois meses a frente: sem cardapio do seed.
  const alvo = new Date(`${hojeNaEscola()}T00:00:00Z`);
  alvo.setUTCMonth(alvo.getUTCMonth() + 2, 1);
  const mes = alvo.toISOString().slice(0, 7);
  await page.goto(`/cardapio?visao=mes&mes=${mes}`);
  await expect(page.getByTestId("semana-4")).toBeVisible();
  await expect(page.getByTestId("estado-mes")).toContainText("sem cardápio");

  await page.getByRole("button", { name: "Gerar mês" }).click();
  await expect(page.getByTestId("estado-mes")).toContainText(
    "Mês válido. Alterações ainda não salvas.",
  );
  await expect(page.getByTestId("impacto-estoque")).toContainText("Este mês consome");
  for (const n of [1, 2, 3, 4]) {
    await expect(page.getByTestId(`semana-${n}`)).not.toContainText("problema");
  }
  await page.getByRole("button", { name: "Salvar mês" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Mês salvo." }).first()).toBeVisible();

  await page.reload();
  await expect(page.getByTestId("estado-mes")).toContainText("Mês salvo.");

  // Limpar mes pede confirmacao e deixa salvar a remocao.
  await page.getByRole("button", { name: "Limpar mês" }).click();
  await page
    .getByRole("dialog", { name: "Limpar mês" })
    .getByRole("button", { name: "Limpar" })
    .click();
  await expect(page.getByTestId("estado-mes")).toContainText("sem cardápio");
});
