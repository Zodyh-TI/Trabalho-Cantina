import { test } from "@playwright/test";
import { entrar } from "./ajuda";
const D =
  "C:/Users/mateu/AppData/Local/Temp/claude/f2f00fba312cad9e/87b58b8d-1641-44b1-ac10-b45775c1b109/scratchpad/shots2";
test("capturas", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await entrar(page);
  await page.waitForURL(/painel/);
  await page.getByRole("radio", { name: "Mês" }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({
    path: `${D}/v2-painel-mes.png`,
    clip: { x: 130, y: 370, width: 840, height: 470 },
  });
  await page.goto("/fornecedores");
  await page.waitForTimeout(4000);
  await page.screenshot({
    path: `${D}/v2-fornecedores.png`,
    clip: { x: 130, y: 340, width: 840, height: 530 },
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  await page.waitForTimeout(4000);
  await page.locator("#titulo-gasto").scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${D}/v2-fornecedores-375.png` });
});
