// Cria um banco SQLite proprio para os testes, separado do banco de desenvolvimento.
import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

export const URL_BANCO_TESTE = "file:./prisma/test.db";

export default function prepararBanco() {
  for (const sufixo of ["", "-journal", "-wal", "-shm"]) {
    rmSync(`prisma/test.db${sufixo}`, { force: true });
  }
  execSync("npx prisma migrate deploy", {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: URL_BANCO_TESTE },
  });
}
