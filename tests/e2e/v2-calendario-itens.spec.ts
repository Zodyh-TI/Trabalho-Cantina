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

/** Uma semana sem feriado, 3 semanas a frente (a mesma regra do teste do cardapio). */
function semanaAlvo(): string {
  let segunda = somarDias(inicioDaSemana(hojeNaEscola()), 21);
  while (diasUteisDaSemana(segunda).some((d) => FERIADOS[d])) segunda = somarDias(segunda, 7);
  return segunda;
}

async function planejados(page: Page): Promise<number | null> {
  const contador = page.getByTestId("contador-dias");
  if ((await contador.count()) === 0) return null;
  const texto = (await contador.textContent()) ?? "";
  const m = texto.match(/(\d+) dias planejados no ano/);
  return m ? Number(m[1]) : null;
}

test("feriado nao previsto cancela a entrega planejada e atualiza o contador; sabado de reposicao repoe", async ({
  page,
}) => {
  const segunda = semanaAlvo();
  const [, , quarta] = diasUteisDaSemana(segunda);
  // Sabado anterior a semana: dentro do ano letivo de exemplo (o seguinte pode ja estar fora).
  const sabado = somarDias(segunda, -2);
  await entrar(page);
  await page.waitForURL(/\/painel$/);

  await page.goto(`/cardapio?semana=${segunda}&gerar=1`);
  // Se outro teste ja salvou esta semana, nao ha alteracao a salvar: ela ja esta planejada.
  const salvar = page.getByRole("button", { name: "Salvar", exact: true });
  // Espera a geracao automatica terminar antes de decidir se ha algo a salvar.
  await expect(page.getByText(/Semana válida|Semana salva/)).toBeVisible();
  if (await salvar.isEnabled()) {
    await salvar.click();
    await expect(page.getByRole("status")).toContainText("Semana salva.");
  }

  await page.goto(`/calendario?mes=${quarta.slice(0, 7)}`);
  await expect(page.getByTestId("contador-dias")).toContainText("dias letivos cumpridos");
  const antes = await planejados(page);

  await page.getByRole("button", { name: "Cadastrar feriado não previsto" }).click();
  const dialogo = page.getByRole("dialog", { name: "Feriado não previsto" });
  await dialogo.getByLabel("Data").fill(quarta);
  await expect(dialogo.getByRole("alert")).toContainText(
    `Existe uma entrega planejada para ${formatarDiaMes(quarta)}`,
  );
  await expect(dialogo.getByRole("alert")).toContainText("Ela será cancelada.");
  await dialogo.getByRole("radio", { name: "Ponto facultativo" }).click();
  await dialogo.getByRole("button", { name: "Cadastrar" }).click();
  await expect(page.getByRole("status")).toContainText("A entrega planejada foi cancelada.");
  await expect(page.getByTestId(`dia-${quarta}`)).toHaveAccessibleName(/não letivo/);
  if (antes !== null) {
    await expect.poll(() => planejados(page)).toBe(antes - 1);
  }

  // Sabado de reposicao com lanche: volta a contar.
  await page.goto(`/calendario?mes=${sabado.slice(0, 7)}`);
  await page.getByTestId(`dia-${sabado}`).click();
  const repor = page.getByRole("dialog", { name: /^Sábado/ });
  await repor.getByRole("switch", { name: "Reposição" }).click();
  await repor.getByRole("radio", { name: "Lanche" }).click();
  await repor.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByRole("status")).toContainText("marcado como reposição com lanche");
  await expect(page.getByTestId(`dia-${sabado}`)).toHaveAccessibleName(/reposição com lanche/);
  if (antes !== null) {
    await expect.poll(() => planejados(page)).toBe(antes);
  }
});

test("admin cadastra item novo; operador nao ve cadastro de item nem de feriado", async ({
  page,
  browser,
}) => {
  await entrar(page);
  await page.waitForURL(/\/painel$/);
  await page.goto("/itens");
  const nome = `Iogurte ${Date.now() % 100000}`;
  await page.getByRole("button", { name: "Novo item" }).click();
  const dialogo = page.getByRole("dialog", { name: "Novo item" });
  await dialogo.getByLabel("Nome").fill(nome);
  await dialogo.getByRole("radio", { name: "Bebida" }).click();
  await dialogo.getByLabel("Custo unitário de referência (R$)").fill("2,30");
  await dialogo.getByRole("switch", { name: "Pode acompanhar lanche" }).click();
  await dialogo.getByRole("button", { name: "Cadastrar" }).click();
  const card = page.getByTestId(`item-${nome}`);
  await expect(card).toContainText("Não acompanha lanche");
  await expect(card).toContainText("R$ 2,30");

  const contexto = await browser.newContext({ storageState: "tests/e2e/.estado/consentido.json" });
  const op = await contexto.newPage();
  await entrar(op, "operador2@ifsp.edu.br", "operador-e2e-senha");
  await expect(op).toHaveURL(/\/painel$/);
  await op.goto("/itens");
  await expect(op.getByRole("heading", { level: 1, name: "Itens" })).toBeVisible();
  await expect(op.getByRole("button", { name: "Novo item" })).toHaveCount(0);
  await expect(op.getByRole("switch", { name: "Ativo" })).toHaveCount(0);
  await op.goto("/calendario");
  await expect(op.getByRole("button", { name: "Cadastrar feriado não previsto" })).toHaveCount(0);
  await contexto.close();
});
