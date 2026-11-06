// Popula o banco: catalogo, usuario inicial, feriados e duas semanas de exemplo.
// A senha do usuario vem de SEED_ADMIN_PASSWORD e e gravada apenas como hash Argon2id.

import "dotenv/config";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../src/generated/prisma/client";
import { CATALOGO_INICIAL } from "../src/domain/catalogo";
import { hojeNaEscola, inicioDaSemana, somarDias } from "../src/domain/datas";
import { gerarSemana, validarSemana, type ItemCardapio } from "../src/domain/menu-rules";
import { gerarHashSenha } from "../src/lib/senha";

const FERIADOS: Record<string, string> = {
  "2026-11-20": "Dia da Consciência Negra",
  "2026-12-25": "Natal",
  "2027-01-01": "Confraternização Universal",
  "2027-02-08": "Carnaval",
  "2027-02-09": "Carnaval",
  "2027-03-26": "Sexta-feira Santa",
  "2027-04-21": "Tiradentes",
  "2027-05-27": "Corpus Christi",
};

function obrigatoria(nome: string): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`Variavel ${nome} nao definida no .env`);
  return valor;
}

async function main() {
  const producao = process.env.NODE_ENV === "production";
  const email = obrigatoria("SEED_ADMIN_EMAIL").trim().toLowerCase();
  const senha = obrigatoria("SEED_ADMIN_PASSWORD");
  const nome = process.env.SEED_ADMIN_NAME?.trim() || "Administrador";

  if (producao && senha.length < 8) {
    throw new Error("Em producao, SEED_ADMIN_PASSWORD precisa ter pelo menos 8 caracteres.");
  }

  const db = new PrismaClient({
    adapter: new PrismaLibSql({ url: obrigatoria("DATABASE_URL") }),
  });

  try {
    const senhaHash = await gerarHashSenha(senha, process.env.AUTH_PEPPER || undefined);
    const usuario = await db.usuario.upsert({
      where: { email },
      update: { nome, senhaHash, papel: "ADMIN", deveTrocarSenha: producao },
      create: { email, nome, senhaHash, papel: "ADMIN", deveTrocarSenha: producao },
    });

    for (const item of CATALOGO_INICIAL) {
      await db.item.upsert({ where: { nome: item.nome }, update: item, create: item });
    }

    await db.configuracao.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });

    for (const [data, observacao] of Object.entries(FERIADOS)) {
      await db.diaLetivo.upsert({
        where: { data },
        update: { letivo: false, observacao },
        create: { data, letivo: false, observacao },
      });
    }

    const itens: ItemCardapio[] = await db.item.findMany();
    const calendario = Object.fromEntries(
      (await db.diaLetivo.findMany()).map((d) => [d.data, d.letivo]),
    );

    const hoje = hojeNaEscola();
    const segundaAtual = inicioDaSemana(hoje);
    let semente = 2026;

    for (const segunda of [segundaAtual, somarDias(segundaAtual, 7)]) {
      const semana = gerarSemana(segunda, calendario, itens, semente++);
      if (validarSemana(semana, calendario).length > 0) {
        throw new Error(`Semana de exemplo invalida: ${segunda}`);
      }
      await db.entrega.deleteMany({
        where: { data: { gte: segunda, lte: somarDias(segunda, 6) } },
      });
      for (const entrega of semana) {
        await db.entrega.create({
          data: {
            data: entrega.data,
            itemPrincipalId: entrega.itemPrincipal!.id,
            bebidaId: entrega.bebida!.id,
            status: entrega.data < hoje ? "ENTREGUE" : "PLANEJADA",
            criadoPorId: usuario.id,
          },
        });
      }
    }

    const total = await db.entrega.count();
    console.log(`Seed concluido: ${itens.length} itens, ${total} entregas, usuario ${email}.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((erro: unknown) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
