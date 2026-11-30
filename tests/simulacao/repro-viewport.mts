// Reproduz a excecao de View Transition quando a tela muda de tamanho no meio da troca
// de aba (teclado do celular fechando, rotacao). Uso: npx tsx tests/simulacao/repro-viewport.mts
import "dotenv/config";
import { chromium } from "@playwright/test";
import { OPERADOR2 as CONTA, BASE } from "./comum";
const browser = await chromium.launch();
const ctx = await browser.newContext({
  baseURL: BASE,
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
await ctx.addCookies([
  {
    name: "consentimento",
    value: encodeURIComponent(
      JSON.stringify({
        versao: 1,
        data: new Date().toISOString(),
        categorias: { funcional: false, analitico: false },
      }),
    ),
    url: BASE,
  },
]);
const page = await ctx.newPage();
const erros: string[] = [];
page.on("pageerror", (e) => erros.push(e.message));
page.on("console", (m) => m.type() === "error" && erros.push(m.text()));
await page.goto("/login");
await page.getByLabel("E-mail").fill(CONTA.email);
await page.getByLabel("Senha", { exact: true }).fill(CONTA.senha);
await page.getByRole("button", { name: "Entrar" }).click();
await page.waitForURL(/painel/);
await page.waitForTimeout(2500);
for (const [i, s] of ["Itens", "Estoque", "Calendário", "Painel"].entries()) {
  await page.getByRole("link", { name: s, exact: true }).first().click();
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 390, height: i % 2 ? 844 : 600 });
  await page.waitForTimeout(2500);
}
console.log(erros.length ? `ERROS (${erros.length}):\n${erros.join("\n")}` : "Console limpo");
await browser.close();
process.exitCode = erros.length ? 1 : 0;
