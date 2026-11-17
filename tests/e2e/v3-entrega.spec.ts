// v3 etapa 4: quantidade realmente entregue, registrada pelo Cardapio ou pelo Estoque.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { hojeNaEscola } from "../../src/domain/datas";
import { entrar } from "./ajuda";

const HOJE = hojeNaEscola();

async function saldoDe(page: Page, produto: string): Promise<number> {
  const linha = page
    .getByTestId("tabela-saldo")
    .getByRole("row", { name: `Abrir ${produto}`, exact: true });
  const texto = (await linha.locator("td").nth(2).textContent()) ?? "0";
  return Number(texto.replace(/\D/g, "")) || 0;
}

/** Preenche e confirma o modal de registro (ou de correcao, com motivo). */
async function registrar(
  page: Page,
  botao: Locator,
  principal: number,
  motivo = "Contagem no refeitório",
) {
  await botao.click();
  const dialogo = page.getByRole("dialog", { name: /Registrar entrega|Corrigir quantidade/ });
  await expect(dialogo).toBeVisible();
  await dialogo.getByLabel(/^(Lanches|Biscoitos) entregues$/).fill(String(principal));
  const motivoCampo = dialogo.getByLabel("Motivo da correção");
  if (await motivoCampo.isVisible()) await motivoCampo.fill(motivo);
  await dialogo.getByRole("button", { name: /Confirmar entrega|Salvar correção/ }).click();
  await expect(page.getByRole("status")).toContainText(/registrada|corrigida/);
}

test.describe.configure({ mode: "serial" });

test("registra pelo Cardapio e confere no Estoque; corrige pelo Estoque e confere no Cardapio", async ({
  page,
}) => {
  await entrar(page);
  await page.waitForURL(/\/painel$/);

  await page.goto("/cardapio?visao=semana");
  const celula = page.getByTestId(`dia-${HOJE}`);
  test.skip((await celula.count()) === 0, "Hoje nao e dia letivo.");
  const botaoCardapio = celula.getByRole("button", {
    name: /^(Registrar entrega|Corrigir quantidade)$/,
  });
  test.skip((await botaoCardapio.count()) === 0, "Sem entrega cadastrada para hoje.");

  // Nomes do principal e da bebida, pelo card do Estoque.
  await page.goto("/estoque");
  const card = page.getByTestId("entrega-hoje");
  const principal = ((await card.getByTestId("principal-hoje").textContent()) ?? "").trim();
  const antes = await saldoDe(page, principal);

  // Registro pelo Cardapio.
  await page.goto("/cardapio?visao=semana");
  await registrar(page, botaoCardapio, 285);
  await expect(celula.getByTestId(`diferenca-${HOJE}`)).toContainText(
    /Entregues 285 de [\d.]+ planejados/,
  );

  // Conferido no Estoque: card de hoje e baixa pelas quantidades reais.
  await page.goto("/estoque");
  await expect(card.getByTestId("diferenca-entrega")).toContainText(
    /Entregues 285 de [\d.]+ planejados/,
  );
  await expect(card.getByRole("button", { name: "Corrigir quantidade" })).toBeVisible();
  const depoisRegistro = await saldoDe(page, principal);

  // Correcao pelo Estoque: 285 -> 280 devolve 5 ao saldo (estorno + nova baixa).
  await registrar(page, card.getByRole("button", { name: "Corrigir quantidade" }), 280);
  await expect.poll(() => saldoDe(page, principal)).toBe(depoisRegistro + 5);
  await page.getByRole("radio", { name: "Movimentações" }).click();
  await expect(
    page.getByText(/Correção de quantidade: Contagem no refeitório/).first(),
  ).toBeVisible();

  // Conferido no Cardapio.
  await page.goto("/cardapio?visao=semana");
  await expect(page.getByTestId(`dia-${HOJE}`).getByTestId(`diferenca-${HOJE}`)).toContainText(
    /Entregues 280 de [\d.]+ planejados/,
  );
  // Visao Mes mostra o mesmo registro.
  await page.goto("/cardapio?visao=mes");
  await expect(page.getByTestId(`mes-${HOJE}`)).toContainText(/Entregues 280 de/);
  expect(antes).toBeGreaterThan(0);
});

test("bloqueia quantidade acima do saldo e oferece registrar recebimento", async ({ page }) => {
  await entrar(page);
  await page.waitForURL(/\/painel$/);
  await page.goto("/estoque");
  const card = page.getByTestId("entrega-hoje");
  const botao = card.getByRole("button", { name: /^(Registrar entrega|Corrigir quantidade)$/ });
  test.skip((await botao.count()) === 0, "Sem entrega cadastrada para hoje.");
  await botao.click();
  const dialogo = page.getByRole("dialog", { name: /Registrar entrega|Corrigir quantidade/ });
  const bebidas = dialogo.getByLabel("Bebidas entregues");
  const dica =
    (await dialogo
      .getByText(/disponíveis$/)
      .nth(1)
      .textContent()) ?? "";
  const disponivel = Number(dica.replace(/\D/g, ""));
  await bebidas.fill(String(disponivel + 1));
  await expect(
    dialogo.getByText(/^Estoque insuficiente de .+: [\d.]+ disponíveis\.$/),
  ).toBeVisible();
  await expect(dialogo.getByRole("link", { name: "Registrar recebimento" })).toBeVisible();
  await expect(
    dialogo.getByRole("button", { name: /Confirmar entrega|Salvar correção/ }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
});
