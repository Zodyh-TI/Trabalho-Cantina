import { expect, test, type Browser } from "@playwright/test";
import { entrar } from "./ajuda";

const OPERADOR = { email: "operador@ifsp.edu.br", senha: "operador-e2e-senha" };

async function novaSessao(browser: Browser, email: string, senha: string) {
  const contexto = await browser.newContext({ storageState: "tests/e2e/.estado/consentido.json" });
  const page = await contexto.newPage();
  await entrar(page, email, senha);
  return { contexto, page };
}

test("admin cadastra usuario com senha temporaria; troca obrigatoria e desativacao encerram acesso", async ({
  page,
  browser,
}) => {
  await entrar(page);
  await page.waitForURL(/\/painel$/);
  await page.goto("/configuracoes");
  await page.getByRole("link", { name: "Gerenciar usuários" }).click();
  await expect(page).toHaveURL(/\/configuracoes\/usuarios$/);

  const email = `novo${Date.now()}@ifsp.edu.br`;
  await page.getByRole("button", { name: "Novo usuário" }).click();
  const dialogo = page.getByRole("dialog", { name: "Novo usuário" });
  await dialogo.getByLabel("Nome").fill("Pessoa Nova");
  await dialogo.getByLabel("E-mail").fill(email);
  await dialogo.getByRole("button", { name: "Cadastrar" }).click();
  const senha = (await page.getByTestId("senha-temporaria").textContent())!.trim();
  expect(senha).toMatch(/^[A-Za-z0-9]{12}$/);
  await page
    .getByRole("dialog", { name: "Senha temporária" })
    .getByRole("button", { name: "Fechar" })
    .click();
  await expect(page.getByRole("row").filter({ hasText: email })).toContainText("Ativo");

  // Primeiro acesso: obrigado a trocar a senha.
  const nova = await novaSessao(browser, email, senha);
  await expect(nova.page).toHaveURL(/\/configuracoes$/);
  await expect(nova.page.getByRole("alert").filter({ hasText: "Troque a senha" })).toBeVisible();

  // Desativar encerra a sessao dela.
  await page
    .getByRole("row")
    .filter({ hasText: email })
    .getByRole("button", { name: "Desativar" })
    .click();
  await expect(page.getByRole("row").filter({ hasText: email })).toContainText("Inativo");
  await nova.page.goto("/configuracoes");
  await expect(nova.page).toHaveURL(/\/login$/);
  await nova.contexto.close();

  // O admin nao tem botao para desativar a si mesmo.
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: "luiscae@ifsp.edu.br" })
      .getByRole("button", { name: "Desativar" }),
  ).toHaveCount(0);
});

test("operador nao acessa Usuarios nem pela URL nem chamando a action direto", async ({
  page,
  browser,
}) => {
  // Admin abre Usuarios e dispara "Nova senha" para o operador: guardamos a requisicao da action.
  await entrar(page);
  await page.waitForURL(/\/painel$/);
  await page.goto("/configuracoes/usuarios");
  const capturada = page.waitForRequest(
    (r) => r.method() === "POST" && !!r.headers()["next-action"],
  );
  await page
    .getByRole("row")
    .filter({ hasText: OPERADOR.email })
    .getByRole("button", { name: "Nova senha" })
    .click();
  const requisicao = await capturada;
  const senhaNova = (await page.getByTestId("senha-temporaria").textContent())!.trim();

  // Operador entra com a senha temporaria e troca a senha.
  const op = await novaSessao(browser, OPERADOR.email, senhaNova);
  await expect(op.page).toHaveURL(/\/configuracoes$/);
  await op.page.getByLabel("Senha atual").fill(senhaNova);
  await op.page.getByLabel("Nova senha", { exact: true }).fill("cantina bloco c 2026");
  await op.page.getByLabel("Confirmar nova senha").fill("cantina bloco c 2026");
  await op.page.getByRole("button", { name: "Trocar senha" }).click();
  await expect(op.page.getByRole("status")).toContainText("Senha alterada.");

  // Sem atalho na interface e 404 pela URL.
  await op.page.goto("/configuracoes");
  await expect(op.page.getByRole("link", { name: "Gerenciar usuários" })).toHaveCount(0);
  // A pagina e dinamica (streaming): o 404 aparece no conteudo, sem nenhum dado de usuario.
  await op.page.goto("/configuracoes/usuarios");
  await expect(op.page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  await expect(op.page.getByText("luiscae@ifsp.edu.br")).toHaveCount(0);

  // Chamada direta a action, de dentro da pagina do operador (cookie e Origin dele).
  const texto = await op.page.evaluate(
    async ({ url, acao, tipo, corpo }) => {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Next-Action": acao, "Content-Type": tipo, Accept: "text/x-component" },
        body: corpo,
      });
      return r.text();
    },
    {
      url: requisicao.url(),
      acao: requisicao.headers()["next-action"],
      tipo: requisicao.headers()["content-type"] ?? "text/plain;charset=UTF-8",
      corpo: requisicao.postData() ?? "",
    },
  );
  expect(texto).toContain("Apenas administradores podem fazer isso.");

  // E a senha do operador continua a que ele escolheu (nada foi redefinido).
  await op.contexto.close();
  const denovo = await novaSessao(browser, OPERADOR.email, "cantina bloco c 2026");
  await expect(denovo.page).toHaveURL(/\/painel$/);
  await denovo.contexto.close();
});
