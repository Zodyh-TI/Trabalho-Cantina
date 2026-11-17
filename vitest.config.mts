import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    globalSetup: ["tests/setup/banco-de-teste.ts"],
    // Os testes de banco compartilham um arquivo SQLite; rodar arquivos em sequencia evita bloqueios.
    fileParallelism: false,
    testTimeout: 20_000,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: "file:./prisma/test.db",
      AUTH_PEPPER: "pepper-somente-para-testes-0123",
      APP_ORIGIN: "http://localhost:3000",
      // Segredos ficticios de teste (baixa entropia de proposito).
      PRONTUARIO_PEPPER: "pepper-prontuario-somente-para-testes-0123",
      PRONTUARIO_KEY: "YWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWE=",
    },
    coverage: {
      provider: "v8",
      include: ["src/domain/**/*.ts"],
      thresholds: {
        "src/domain/menu-rules.ts": { lines: 100, branches: 100, functions: 100, statements: 100 },
        "src/domain/stock-projection.ts": {
          lines: 100,
          branches: 100,
          functions: 100,
          statements: 100,
        },
        "src/domain/ano-letivo.ts": { lines: 100, branches: 100, functions: 100, statements: 100 },
        "src/domain/cardapio-mes.ts": {
          lines: 100,
          branches: 100,
          functions: 100,
          statements: 100,
        },
        "src/domain/estoque.ts": { lines: 100, branches: 100, functions: 100, statements: 100 },
      },
    },
  },
});
