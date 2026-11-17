// v3 etapa 7: avaliacao com prontuario, uma por aluno por dia.
import { expect, test, type Browser } from "@playwright/test";
import { entrar } from "./ajuda";

async function abrirAvaliacao(browser: Browser) {
  const contexto = await browser.newContext({
    viewport: { width: 375, height: 812 },
    storageState: { cookies: [], origins: [] },
  });
  const pagina = await contexto.newPage();
  await pagina.goto("/avaliacao");
  return { contexto, pagina };
}

test("prontuario invalido e recusado; dois prontuarios no mesmo IP sao aceitos; operador ve mascarado", async ({
  browser,
}) => {
  const { contexto, pagina } = await abrirAvaliacao(browser);
  test.skip(
    (await pagina.getByTestId("lanche-avaliado").count()) === 0,
    "Nenhum lanche para avaliar agora.",
  );
  const campo = pagina.getByLabel("Prontuário");
  await expect(campo).toHaveAttribute("autocomplete", "off");
  await expect(campo).toHaveAttribute("inputmode", "text");

  // Formato invalido: mensagem e nada enviado.
  await campo.fill("12345");
  await pagina.getByRole("radio", { name: /^5 de 5/ }).click();
  await pagina.getByRole("button", { name: "Enviar avaliação" }).click();
  await expect(pagina.getByText("Prontuário inválido. Use o formato CJ3012345.")).toBeVisible();

  // Dois alunos no mesmo aparelho (mesmo IP): os dois sao aceitos.
  const base = Date.now() % 10000;
  const primeiro = `CJ31${String(base).padStart(5, "0")}`;
  const segundo = `CJ32${String(base).padStart(5, "0")}`;
  for (const prontuario of [primeiro, segundo]) {
    await pagina.goto("/avaliacao");
    await pagina.getByLabel("Prontuário").fill(prontuario);
    await pagina.getByRole("radio", { name: /^5 de 5/ }).click();
    await pagina.waitForTimeout(3200);
    await pagina.getByRole("button", { name: "Enviar avaliação" }).click();
    await expect(pagina.getByText("Avaliação enviada. Obrigado.")).toBeVisible();
  }
  await contexto.close();

  // Operador ve o prontuario mascarado (CJ31•••xx), nunca completo.
  const equipe = await browser.newContext({ storageState: "tests/e2e/.estado/consentido.json" });
  const op = await equipe.newPage();
  await entrar(op, "operador2@ifsp.edu.br", "operador-e2e-senha");
  await expect(op).toHaveURL(/\/painel$/);
  await op.goto("/ocorrencias?origem=ALUNO");
  const mascarado = `${primeiro.slice(0, 4)}•••${primeiro.slice(-2)}`;
  await expect(op.getByTestId("prontuario").filter({ hasText: mascarado }).first()).toBeVisible();
  await expect(op.getByText(primeiro)).toHaveCount(0);
  await equipe.close();
});
