import type { Page } from "@playwright/test";

export const EMAIL = "luiscae@ifsp.edu.br";
export const SENHA = "1234";

export async function entrar(page: Page, email = EMAIL, senha = SENHA) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(senha);
  await page.getByRole("button", { name: "Entrar" }).click();
}
