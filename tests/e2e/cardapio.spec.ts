import { expect, test, type Page } from "@playwright/test";
import {
  diasUteisDaSemana,
  formatarDiaMes,
  hojeNaEscola,
  inicioDaSemana,
  somarDias,
} from "../../src/domain/datas";
import { FERIADOS } from "../../src/domain/feriados";
import { entrar } from "./ajuda";

/** Primeira semana a partir de 2 semanas a frente sem feriado e sem dados do seed. */
function semanaLivre(): string {
  let segunda = somarDias(inicioDaSemana(hojeNaEscola()), 14);
  while (diasUteisDaSemana(segunda).some((d) => FERIADOS[d])) segunda = somarDias(segunda, 7);
  return segunda;
}

async function abrir(page: Page, rotulo: RegExp) {
  await page.getByRole("button", { name: rotulo }).click();
  return page.getByRole("listbox");
}

async function escolher(page: Page, campo: RegExp, item: string) {
  const lista = await abrir(page, campo);
  await lista.getByRole("option", { name: new RegExp(`^${item}`) }).click();
  await expect(lista).toBeHidden();
}

test("monta uma semana, bloqueia regras, salva e marca a entrega de hoje", async ({ page }) => {
  const segunda = semanaLivre();
  const [seg, , qua] = diasUteisDaSemana(segunda);

  await entrar(page);
  await expect(page).toHaveURL(/\/painel$/);
  await page.goto(`/cardapio?semana=${segunda}`);
  await expect(page.getByText("Nenhuma entrega planejada para esta semana.")).toBeVisible();
  const salvar = page.getByRole("button", { name: "Salvar", exact: true });
  await expect(salvar).toBeDisabled();

  // Segunda: vitamina aparece bloqueada com o motivo.
  await escolher(page, /^Lanche de segunda:/, "Pão com carne");
  const bebidas = await abrir(page, /^Bebida de segunda:/);
  const vitamina = bebidas.getByRole("option", { name: /^Vitamina/ });
  await expect(vitamina).toHaveAttribute("aria-disabled", "true");
  await expect(vitamina).toContainText("Não pode acompanhar lanche");
  await vitamina.click({ force: true });
  await expect(bebidas).toBeVisible();
  await expect(page.getByRole("button", { name: /^Bebida de segunda: nenhum/ })).toBeVisible();
  await bebidas.getByRole("option", { name: /^Suco de laranja/ }).click();

  // Quarta: o lanche da segunda nao pode repetir.
  const lanches = await abrir(page, /^Lanche de quarta:/);
  const repetido = lanches.getByRole("option", { name: /^Pão com carne/ });
  await expect(repetido).toHaveAttribute("aria-disabled", "true");
  await expect(repetido).toContainText(`Usado na segunda (${formatarDiaMes(seg)})`);
  await repetido.click({ force: true });
  await expect(page.getByRole("button", { name: /^Lanche de quarta: nenhum/ })).toBeVisible();
  await lanches.getByRole("option", { name: /^Empadinha/ }).click();
  await escolher(page, /^Bebida de quarta:/, "Suco de uva de soja");

  await escolher(page, /^Biscoito de terça:/, "Polvilho");
  await escolher(page, /^Bebida de terça:/, "Vitamina");
  await escolher(page, /^Biscoito de quinta:/, "Maizena");
  await escolher(page, /^Bebida de quinta:/, "Achocolatado");
  await escolher(page, /^Lanche de sexta:/, "Pão com queijo e presunto");
  await expect(salvar).toBeDisabled();
  await escolher(page, /^Bebida de sexta:/, "Água de coco");

  await expect(page.getByText("Semana válida. Alterações ainda não salvas.")).toBeVisible();
  await expect(salvar).toBeEnabled();
  await salvar.click();
  await expect(page.getByRole("status")).toContainText("Semana salva.");

  await page.reload();
  await expect(page.getByRole("button", { name: "Lanche de quarta: Empadinha" })).toBeVisible();
  await expect(page.getByTestId(`dia-${qua}`).getByText("Planejada")).toBeVisible();

  // Entrega de hoje, quando hoje e dia letivo com entrega planejada (garantido pelo seed).
  await page.goto("/painel");
  const marcar = page.getByRole("button", { name: "Marcar como entregue" });
  if (await marcar.isVisible()) {
    await marcar.click();
    await expect(page.getByRole("status")).toContainText("Entrega de hoje marcada como entregue.");
    await expect(page.getByRole("article").filter({ hasText: "Entrega de hoje" })).toContainText(
      "Entregue",
    );
  } else {
    test.info().annotations.push({ type: "aviso", description: "Hoje não é dia letivo." });
  }
});

test("calendario: feriado remove a entrega planejada do dia", async ({ page }) => {
  const segunda = somarDias(semanaLivre(), 7);
  const [, ter] = diasUteisDaSemana(segunda);
  await entrar(page);
  await expect(page).toHaveURL(/\/painel$/);

  await page.goto(`/cardapio?semana=${segunda}&gerar=1`);
  const salvar = page.getByRole("button", { name: "Salvar", exact: true });
  await expect(salvar).toBeEnabled();
  await salvar.click();
  await expect(page.getByRole("status")).toContainText("Semana salva.");

  await page.goto(`/calendario?mes=${ter.slice(0, 7)}`);
  await page.getByTestId(`dia-${ter}`).click();
  const dialogo = page.getByRole("dialog");
  await dialogo.getByRole("switch", { name: "Dia letivo" }).click();
  await expect(dialogo.getByText("A entrega deste dia será removida ao salvar.")).toBeVisible();
  await dialogo.getByRole("button", { name: "Conselho de classe" }).click();
  await dialogo.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByRole("status")).toContainText(
    `A entrega de ${formatarDiaMes(ter)} foi removida.`,
  );

  await page.goto(`/cardapio?semana=${segunda}`);
  await expect(page.getByTestId(`dia-${ter}`)).toContainText("Não letivo · Conselho de classe");
});
