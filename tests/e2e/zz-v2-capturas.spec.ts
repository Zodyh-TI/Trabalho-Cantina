import { writeFileSync } from "node:fs";
import { test } from "@playwright/test";
import { entrar } from "./ajuda";
const D =
  "C:/Users/mateu/AppData/Local/Temp/claude/f2f00fba312cad9e/dd1adb05-b21a-4af5-83a4-36fba9f25cc8/scratchpad/shots";
test("capturas fase 8", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const cel = await browser.newContext({
    viewport: { width: 375, height: 812 },
    colorScheme: "light",
    storageState: { cookies: [], origins: [] },
  });
  const a = await cel.newPage();
  await a.goto("/avaliacao");
  await a.waitForTimeout(2000);
  await a.screenshot({ path: `${D}/v2-avaliacao.png`, fullPage: true });
  await cel.close();
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await entrar(page);
  await page.waitForURL(/painel/);
  await page.goto("/ocorrencias");
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${D}/v2-ocorrencias.png` });
  const r = await page.request.get("/api/relatorios/avaliacoes");
  writeFileSync(
    "C:/Users/mateu/AppData/Local/Temp/claude/f2f00fba312cad9e/dd1adb05-b21a-4af5-83a4-36fba9f25cc8/scratchpad/shots/relatorio.pdf",
    await r.body(),
  );
});
