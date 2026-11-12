// Cria, no banco de E2E, um usuario com troca de senha obrigatoria e um operador comum.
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
  const hashOperador = await gerarHashSenha(
    "operador-e2e-senha",
    process.env.AUTH_PEPPER || undefined,
  );
  await db.execute({
    sql: `INSERT INTO "Usuario" (id, nome, email, senhaHash, papel, deveTrocarSenha)
          VALUES ('operador-e2e', 'Operadora Cantina', 'operador@ifsp.edu.br', ?, 'OPERADOR', 0)`,
    args: [hashOperador],
  });
  // Segundo operador, so para os testes que nao mexem em senha.
  await db.execute({
    sql: `INSERT INTO "Usuario" (id, nome, email, senhaHash, papel, deveTrocarSenha)
          VALUES ('operador2-e2e', 'Operador Turno B', 'operador2@ifsp.edu.br', ?, 'OPERADOR', 0)`,
    args: [hashOperador],
  });
}

main().catch((erro) => {
  console.error(erro);
  process.exit(1);
});
