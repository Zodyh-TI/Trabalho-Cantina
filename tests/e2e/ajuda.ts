import type { Page } from "@playwright/test";

// Credenciais do usuario do seed, lidas do .env (nunca escritas no codigo).
export const EMAIL = process.env.SEED_ADMIN_EMAIL ?? "luiscae@ifsp.edu.br";
export const SENHA = process.env.SEED_ADMIN_PASSWORD ?? "";

export async function entrar(page: Page, email = EMAIL, senha = SENHA) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(senha);
  await page.getByRole("button", { name: "Entrar" }).click();
}
