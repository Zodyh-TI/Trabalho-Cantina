import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "tests/e2e",
  // Scripts de captura de tela locais (zz-*) nao fazem parte da suite.
  testIgnore: ["**/zz-*.spec.ts"],
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    // Escolha de cookies ja feita; o teste de cookies parte de um navegador limpo.
    storageState: "tests/e2e/.estado/consentido.json",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      APP_ORIGIN: `http://localhost:${PORT}`,
      DATABASE_URL: "file:./prisma/e2e.db",
      NEXT_DIST_DIR: ".next-e2e",
    },
  },
});
