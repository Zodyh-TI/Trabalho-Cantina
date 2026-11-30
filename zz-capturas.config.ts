import base from "./playwright.config";
import { defineConfig } from "@playwright/test";
// Configuracao local de capturas de tela (nao versionada).
// PORTA=3000 usa o servidor aberto pelo usuario; sem PORTA, sobe o servidor de E2E.
const porta = process.env.PORTA;
export default defineConfig({
  ...base,
  testIgnore: [],
  testMatch: [process.env.SPEC ?? "**/zz-v2-*.spec.ts"],
  globalSetup: undefined,
  use: { ...base.use, baseURL: porta ? `http://localhost:${porta}` : base.use?.baseURL },
  webServer: porta ? undefined : base.webServer,
});
