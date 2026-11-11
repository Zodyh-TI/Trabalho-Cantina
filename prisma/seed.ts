// Popula o banco: catalogo, usuario inicial, feriados e duas semanas de exemplo.
// A senha do usuario vem de SEED_ADMIN_PASSWORD e e gravada apenas como hash Argon2id.

import "dotenv/config";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../src/generated/prisma/client";
import { CATALOGO_INICIAL } from "../src/domain/catalogo";
import { FERIADOS } from "../src/domain/feriados";
import { hojeNaEscola, inicioDaSemana, somarDias } from "../src/domain/datas";
import { gerarSemana, validarSemana, type ItemCardapio } from "../src/domain/menu-rules";
import { gerarHashSenha } from "../src/lib/senha";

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

    // Fornecedores de exemplo, so em desenvolvimento: duas semanas de cobrancas para a
    // tela e o relatorio nao comecarem vazios. Valores ilustrativos.
    if (!producao) {
      const exemplos = [
        { nome: "Padaria Bom Pão (exemplo)", fornece: "principal" },
        { nome: "Distribuidora Fonte Viva (exemplo)", fornece: "bebida" },
      ] as const;
      const precoBase: Record<string, number> = { LANCHE: 280, BEBIDA: 190, BISCOITO: 120 };
      const inicioCompras = somarDias(hoje, -13);
      await db.compra.deleteMany({ where: { fornecedor: { nome: { endsWith: "(exemplo)" } } } });
      for (const [n, ex] of exemplos.entries()) {
        const fornecedor = await db.fornecedor.upsert({
          where: { nome: ex.nome },
          update: {},
          create: { nome: ex.nome, contato: "Contato de exemplo" },
        });
        for (let d = inicioCompras; d <= hoje; d = somarDias(d, 1)) {
          const entrega = await db.entrega.findUnique({ where: { data: d } });
          if (!entrega) continue;
          const item = await db.item.findUniqueOrThrow({
            where: { id: ex.fornece === "bebida" ? entrega.bebidaId : entrega.itemPrincipalId },
          });
          // Variacao deterministica de preco e quantidade por dia, sem aleatorio.
          const variacao = (Number(d.slice(8, 10)) * (n + 3)) % 7;
          await db.compra.create({
            data: {
              data: d,
              fornecedorId: fornecedor.id,
              itemId: item.id,
              quantidade: 180 + variacao * 6,
              precoUnitarioCentavos: precoBase[item.categoria] + variacao * 5,
              criadoPorId: usuario.id,
            },
          });
        }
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
