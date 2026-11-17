import { readFileSync, statSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { entrar } from "./ajuda";

// PNG valido de 1x1 pixel (para o upload de foto).
const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("aluno avalia pelo celular sem login; a avaliacao aparece em Ocorrencias; PDF do mes", async ({
  browser,
  page,
}) => {
  const comentario = `Pão frio hoje ${Date.now() % 10000} <script>alert(1)</script>`;

  // Celular, sem sessao.
  const celular = await browser.newContext({
    viewport: { width: 375, height: 812 },
    storageState: { cookies: [], origins: [] },
  });
  const aluno = await celular.newPage();
  await aluno.goto("/avaliacao");
  await expect(aluno).toHaveURL(/\/avaliacao$/);
  await expect(aluno.getByRole("heading", { name: "Avalie o lanche" })).toBeVisible();
  await expect(aluno.getByTestId("lanche-avaliado")).toBeVisible();
  // Nenhum link para o sistema interno, nenhum banner de cookies.
  await expect(aluno.locator("a")).toHaveCount(0);
  await expect(aluno.getByRole("region", { name: "Aviso de cookies" })).toHaveCount(0);
  await expect(
    aluno.getByText(
      "Seu prontuário é usado para permitir uma avaliação por dia e pode ser consultado pela coordenação.",
    ),
  ).toBeVisible();

  // v3: prontuario obrigatorio, normalizado (minusculas, espacos e hifen aceitos).
  const prontuario = `CJ30${String(Date.now() % 100000).padStart(5, "0")}`;
  await aluno
    .getByLabel("Prontuário")
    .fill(
      `${prontuario.slice(0, 2).toLowerCase()} ${prontuario.slice(2, 5)}-${prontuario.slice(5)}`,
    );
  await aluno.getByRole("radio", { name: /^2 de 5/ }).click();
  await aluno.getByText("Temperatura", { exact: true }).click();
  await aluno.getByLabel("Comentário (opcional)").fill(comentario);
  // Tempo minimo entre abrir e enviar: 3 s.
  await aluno.waitForTimeout(3200);
  await aluno.getByRole("button", { name: "Enviar avaliação" }).click();
  await expect(aluno.getByText("Avaliação enviada. Obrigado.")).toBeVisible();
  // Sem cookie: o limite e o prontuario.
  expect((await celular.cookies()).find((c) => c.name === "avaliacao_enviada")).toBeUndefined();
  // O mesmo prontuario nao avalia de novo no mesmo dia, nem de outro aparelho.
  await aluno.reload();
  await aluno.getByLabel("Prontuário").fill(prontuario);
  await aluno.getByRole("radio", { name: /^4 de 5/ }).click();
  await aluno.waitForTimeout(3200);
  await aluno.getByRole("button", { name: "Enviar avaliação" }).click();
  await expect(aluno.getByText("Este prontuário já enviou uma avaliação hoje.")).toBeVisible();
  await celular.close();

  // Equipe ve a avaliacao em Ocorrencias, com o comentario como texto.
  await entrar(page);
  await expect(page).toHaveURL(/\/painel$/);
  await page.goto("/ocorrencias?origem=ALUNO");
  const linha = page.locator("li").filter({ hasText: comentario });
  await expect(linha).toBeVisible();
  await expect(linha).toContainText("Aluno");
  await expect(linha).toContainText("Citou: Temperatura");
  // Admin ve o prontuario completo.
  await expect(linha.getByTestId("prontuario")).toHaveText(prontuario);

  // Ocorrencia da equipe com foto.
  await page.goto("/ocorrencias");
  await page.getByRole("button", { name: "Registrar ocorrência" }).click();
  const dialogo = page.getByRole("dialog", { name: "Registrar ocorrência" });
  await expect(dialogo.getByTestId("entrega-relacionada")).toContainText("Entrega:");
  await dialogo.getByRole("radio", { name: "Alta" }).click();
  await dialogo.getByLabel("Descrição").fill("12 pães chegaram com mofo. Separados e devolvidos.");
  await dialogo.getByLabel("Quantidade afetada (opcional)").fill("12");
  await dialogo
    .getByLabel(/^Fotos/)
    .setInputFiles({ name: "pao.png", mimeType: "image/png", buffer: PNG_1PX });
  await dialogo.getByRole("button", { name: "Registrar", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Ocorrência registrada.");
  const registro = page.locator("li").filter({ hasText: "12 pães chegaram com mofo." });
  await expect(registro.getByRole("img", { name: "Foto da ocorrência" })).toBeVisible();
  const foto = await page.request.get(
    (await registro.getByRole("img", { name: "Foto da ocorrência" }).getAttribute("src"))!,
  );
  expect(foto.headers()["content-type"]).toBe("image/webp");

  // PDF do periodo (mes corrente), abaixo de 2 MB.
  await page.getByRole("button", { name: "Gerar relatório PDF" }).click();
  const relatorio = page.getByRole("dialog", { name: "Relatório de avaliações" });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    relatorio.getByRole("link", { name: "Baixar PDF" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    /^relatorio-avaliacoes-\d{4}-\d{2}-\d{2}_a_\d{4}-\d{2}-\d{2}\.pdf$/,
  );
  const caminho = await download.path();
  expect(readFileSync(caminho).subarray(0, 5).toString()).toBe("%PDF-");
  expect(statSync(caminho).size).toBeLessThan(2 * 1024 * 1024);
});

test("a avaliacao publica nao abre o sistema e o PDF exige login", async ({ browser }) => {
  const anonimo = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const p = await anonimo.newPage();
  await p.goto("/ocorrencias");
  await expect(p).toHaveURL(/\/login$/);
  const pdf = await p.request.get("/api/relatorios/avaliacoes", { maxRedirects: 0 });
  expect([302, 303, 307, 401]).toContain(pdf.status());
  await anonimo.close();
});
