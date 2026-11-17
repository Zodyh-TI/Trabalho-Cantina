// Zera os dados do banco, como numa instalacao nova: apaga catalogo de itens, cardapio e
// entregas, estoque (recebimentos, lotes, movimentacoes, alertas), fornecedores, compras,
// ocorrencias e avaliacoes (com as fotos), lista de prontuarios, ano letivo e calendario.
// Mantem: usuarios e sessoes (o login continua valendo), a auditoria (somente insercao,
// protegida por trigger) e os feriados nacionais. As configuracoes voltam ao padrao.
//
// Uso: npm run db:zerar -- --confirmar
// Antes de apagar, copia o arquivo SQLite para prisma/backups/. Recusa rodar em producao.

import "dotenv/config";
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../src/generated/prisma/client";
import { FERIADOS } from "../src/domain/feriados";

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("db:zerar nao roda em producao.");
  }
  if (!process.argv.includes("--confirmar")) {
    throw new Error(
      "Isto apaga os dados do banco. Rode com --confirmar: npm run db:zerar -- --confirmar",
    );
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL nao definida no .env");

  // Backup do arquivo SQLite antes de qualquer alteracao.
  if (url.startsWith("file:")) {
    const arquivo = path.resolve(url.slice("file:".length));
    if (existsSync(arquivo)) {
      const pasta = path.resolve("prisma", "backups");
      mkdirSync(pasta, { recursive: true });
      const carimbo = new Date().toISOString().replace(/[:.]/g, "-");
      const destino = path.join(pasta, `${path.basename(arquivo, ".db")}-${carimbo}.db`);
      copyFileSync(arquivo, destino);
      console.log(`Backup: ${destino}`);
    }
  }

  const db = new PrismaClient({ adapter: new PrismaLibSql({ url }) });
  try {
    const apagados = await db.$transaction(async (tx) => {
      const r: Record<string, number> = {};
      r.movimentacoes = (await tx.movimentacaoEstoque.deleteMany()).count;
      r.anexos = (await tx.anexoOcorrencia.deleteMany()).count;
      r.ocorrencias = (await tx.ocorrencia.deleteMany()).count;
      r.alertas = (await tx.alertaEstoque.deleteMany()).count;
      r.lotes = (await tx.lote.deleteMany()).count;
      r.recebimentos = (await tx.recebimento.deleteMany()).count;
      r.compras = (await tx.compra.deleteMany()).count;
      r.fornecedores = (await tx.fornecedor.deleteMany()).count;
      r.entregas = (await tx.entrega.deleteMany()).count;
      r.itens = (await tx.item.deleteMany()).count;
      r.prontuarios = (await tx.prontuarioAutorizado.deleteMany()).count;
      r.anoLetivo = (await tx.anoLetivo.deleteMany()).count;
      r.calendario = (await tx.diaLetivo.deleteMany()).count;
      r.configuracao = (await tx.configuracao.deleteMany()).count;
      r.tentativasLogin = (await tx.tentativaLogin.deleteMany()).count;
      // Feriados nacionais: fazem parte de uma instalacao nova, como no seed.
      for (const [data, observacao] of Object.entries(FERIADOS)) {
        await tx.diaLetivo.create({ data: { data, letivo: false, tipo: "FERIADO", observacao } });
      }
      return r;
    });

    // Fotos das ocorrencias (fora da pasta publica).
    rmSync(path.resolve("armazenamento", "ocorrencias"), { recursive: true, force: true });

    const resumo = Object.entries(apagados)
      .map(([tabela, n]) => `${tabela}: ${n}`)
      .join(", ");
    console.log(`Banco zerado. Apagados: ${resumo}.`);
    console.log(
      `Mantidos: ${await db.usuario.count()} usuarios, a auditoria e ${Object.keys(FERIADOS).length} feriados nacionais.`,
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((erro: unknown) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
