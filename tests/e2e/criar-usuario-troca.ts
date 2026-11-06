// Cria, no banco de E2E, um usuario com troca de senha obrigatoria.
import "dotenv/config";
import { createClient } from "@libsql/client";
import { gerarHashSenha } from "../../src/lib/senha";

async function main() {
  const db = createClient({ url: process.env.DATABASE_URL! });
  const hash = await gerarHashSenha("senha-provisoria-e2e", process.env.AUTH_PEPPER || undefined);
  await db.execute({
    sql: `INSERT INTO "Usuario" (id, nome, email, senhaHash, papel, deveTrocarSenha)
          VALUES ('troca-e2e', 'Operador Novo', 'troca@ifsp.edu.br', ?, 'OPERADOR', 1)`,
    args: [hash],
  });
}

main().catch((erro) => {
  console.error(erro);
  process.exit(1);
});
