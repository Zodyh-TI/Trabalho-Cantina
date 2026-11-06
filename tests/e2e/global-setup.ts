// Banco proprio para os testes ponta a ponta: recriado, migrado e populado a cada execucao.
import { execSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";

export const URL_BANCO_E2E = "file:./prisma/e2e.db";

export const ESTADO_CONSENTIDO = "tests/e2e/.estado/consentido.json";

/** Estado de navegador com a escolha de cookies ja feita, para o banner nao cobrir a tela. */
function gravarEstadoConsentido() {
  const valor = encodeURIComponent(
    JSON.stringify({
      versao: 1,
      data: new Date().toISOString(),
      categorias: { funcional: false, analitico: false },
    }),
  );
  mkdirSync("tests/e2e/.estado", { recursive: true });
  writeFileSync(
    ESTADO_CONSENTIDO,
    JSON.stringify({
      cookies: [
        {
          name: "consentimento",
          value: valor,
          domain: "localhost",
          path: "/",
          expires: Math.floor(Date.now() / 1000) + 86_400,
          httpOnly: false,
          secure: false,
          sameSite: "Lax",
        },
      ],
      origins: [],
    }),
  );
}

export default function prepararBancoE2E() {
  gravarEstadoConsentido();
  if (process.env.E2E_REUSAR_BANCO) return;
  for (const sufixo of ["", "-journal", "-wal", "-shm"]) {
    rmSync(`prisma/e2e.db${sufixo}`, { force: true });
  }
  const env = { ...process.env, DATABASE_URL: URL_BANCO_E2E };
  execSync("npx prisma migrate deploy", { stdio: "pipe", env });
  execSync("npx tsx prisma/seed.ts", { stdio: "pipe", env });
  execSync("npx tsx tests/e2e/criar-usuario-troca.ts", { stdio: "pipe", env });
}
