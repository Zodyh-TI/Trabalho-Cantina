// Popula o banco: catalogo, usuario inicial, feriados, ano letivo e, em desenvolvimento,
// um mes de historico (entregas, estoque, ocorrencias e avaliacoes) para as telas nao
// comecarem vazias. A senha do usuario vem de SEED_ADMIN_PASSWORD e e gravada so como hash.

import "dotenv/config";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../src/generated/prisma/client";
import { fimParaMeta } from "../src/domain/ano-letivo";
import { CATALOGO_INICIAL } from "../src/domain/catalogo";
import { hojeNaEscola, inicioDaSemana, somarDias, type DataISO } from "../src/domain/datas";
import { planejarBaixa, type LoteSaldo } from "../src/domain/estoque";
import { FERIADOS } from "../src/domain/feriados";
import {
  criarAleatorio,
  gerarSemana,
  validarSemana,
  type Calendario,
  type ItemCardapio,
} from "../src/domain/menu-rules";
import {
  cifrarProntuario,
  hashProntuario,
  segredosDoAmbiente,
  type SegredosProntuario,
} from "../src/lib/prontuario-cripto";
import { gerarHashSenha } from "../src/lib/senha";

function obrigatoria(nome: string): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`Variavel ${nome} nao definida no .env`);
  return valor;
}

/** Marca dos registros de exemplo, para o seed poder ser rodado de novo sem duplicar. */
const MARCA = "SEED";
const ALUNOS_POR_DIA = 300;
/** Item de exemplo com ruptura prevista na semana seguinte (aviso de reposicao). */
const ITEM_COM_RUPTURA = "Suco de uva";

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
      update: { nome, senhaHash, papel: "ADMIN", deveTrocarSenha: producao, ativo: true },
      create: { email, nome, senhaHash, papel: "ADMIN", deveTrocarSenha: producao },
    });

    for (const item of CATALOGO_INICIAL) {
      await db.item.upsert({ where: { nome: item.nome }, update: item, create: item });
    }

    await db.configuracao.upsert({
      where: { id: 1 },
      update: {},
      create: {
        id: 1,
        nomeEscola: "Escola de exemplo",
        alunosAtendidosPorDia: ALUNOS_POR_DIA,
        turmas: JSON.stringify(["1º A", "1º B", "2º A", "2º B", "3º A", "3º B"]),
      },
    });

    for (const [data, observacao] of Object.entries(FERIADOS)) {
      await db.diaLetivo.upsert({
        where: { data },
        update: { letivo: false, tipo: "FERIADO", observacao },
        create: { data, letivo: false, tipo: "FERIADO", observacao },
      });
    }

    const hoje = hojeNaEscola();
    const ano = Number(hoje.slice(0, 4));

    // Ano letivo de exemplo com 200 dias: comeca na primeira segunda de fevereiro, tem duas
    // semanas de recesso em julho e termina quando completa a meta. Em producao o admin
    // cadastra o seu em Configuracoes.
    if (!producao && !(await db.anoLetivo.findFirst({ where: { ativo: true } }))) {
      const recesso = [0, 1, 2, 3, 4, 7, 8, 9, 10, 11].map((n) =>
        somarDias(inicioDaSemana(`${ano}-07-13`), n),
      );
      for (const data of recesso) {
        await db.diaLetivo.upsert({
          where: { data },
          update: {},
          create: { data, letivo: false, tipo: "RECESSO", observacao: "Recesso escolar" },
        });
      }
      const inicio = somarDias(inicioDaSemana(`${ano}-02-07`), 0);
      const fim = fimParaMeta(inicio, 200, await calendario(db));
      await db.anoLetivo.upsert({
        where: { ano },
        update: { inicio, fim, metaDias: 200, ativo: true },
        create: { ano, inicio, fim, metaDias: 200, ativo: true },
      });
    }

    // Sabado de reposicao de exemplo (biscoito), duas semanas atras: conta como dia letivo,
    // entra no cardapio daquela semana e na baixa do estoque.
    if (!producao) {
      const sabado = somarDias(inicioDaSemana(hoje), -9);
      const ativo = await db.anoLetivo.findFirst({ where: { ativo: true } });
      if (ativo && sabado >= ativo.inicio && sabado <= ativo.fim) {
        await db.diaLetivo.upsert({
          where: { data: sabado },
          update: {},
          create: {
            data: sabado,
            letivo: true,
            tipo: "REPOSICAO",
            tipoEntregaReposicao: "BISCOITO",
            observacao: "Reposição",
          },
        });
      }
    }

    const itens: ItemCardapio[] = await db.item.findMany();
    const cal = await calendario(db);
    const segundaAtual = inicioDaSemana(hoje);
    // Producao: semana atual e a proxima. Desenvolvimento: tambem as 5 anteriores (historico).
    const semanas = producao ? [0, 1] : [-5, -4, -3, -2, -1, 0, 1];

    if (!producao) {
      // Remove o exemplo anterior (estoque e ocorrencias) antes de recriar.
      const recebimentos = await db.recebimento.findMany({
        where: { documento: { startsWith: MARCA } },
        select: { id: true },
      });
      const ids = recebimentos.map((r) => r.id);
      await db.movimentacaoEstoque.deleteMany({ where: { lote: { recebimentoId: { in: ids } } } });
      // ipHash = MARCA identifica as ocorrencias de exemplo (nunca e exibido).
      await db.ocorrencia.deleteMany({ where: { ipHash: MARCA } });
      await db.ocorrencia.deleteMany({ where: { lote: { recebimentoId: { in: ids } } } });
      await db.lote.deleteMany({ where: { recebimentoId: { in: ids } } });
      await db.recebimento.deleteMany({ where: { id: { in: ids } } });
    }

    let semente = 2026;
    for (const n of semanas) {
      const segunda = somarDias(segundaAtual, 7 * n);
      const semana = gerarSemana(segunda, cal, itens, semente++);
      if (validarSemana(semana, cal).length > 0) {
        throw new Error(`Semana de exemplo invalida: ${segunda}`);
      }
      const domingo = somarDias(segunda, 6);
      await db.movimentacaoEstoque.deleteMany({
        where: { entrega: { data: { gte: segunda, lte: domingo } } },
      });
      await db.entrega.deleteMany({ where: { data: { gte: segunda, lte: domingo } } });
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

    if (!producao) {
      // A semana seguinte comeca com o item de ruptura (bebida compativel com lanche e com
      // biscoito): o aviso de reposicao do exemplo nao depende do resto do cardapio.
      const itemRuptura = itens.find((i) => i.nome === ITEM_COM_RUPTURA);
      const primeiraDaProxima = await db.entrega.findFirst({
        where: { data: { gte: somarDias(segundaAtual, 7), lte: somarDias(segundaAtual, 13) } },
        orderBy: { data: "asc" },
      });
      if (itemRuptura && primeiraDaProxima) {
        await db.entrega.update({
          where: { id: primeiraDaProxima.id },
          data: { bebidaId: itemRuptura.id },
        });
      }
      await exemploEstoque(db, usuario.id, hoje);
      await exemploOcorrencias(db, usuario.id, hoje);
    }

    const total = await db.entrega.count();
    const ativo = await db.anoLetivo.findFirst({ where: { ativo: true } });
    console.log(
      `Seed concluido: ${itens.length} itens, ${total} entregas, usuario ${email}` +
        (ativo ? `, ano letivo ${ativo.inicio} a ${ativo.fim}.` : "."),
    );
  } finally {
    await db.$disconnect();
  }
}

async function calendario(db: PrismaClient): Promise<Calendario> {
  const dias = await db.diaLetivo.findMany();
  return Object.fromEntries(
    dias.map((d) => [
      d.data,
      d.letivo &&
      d.tipo === "REPOSICAO" &&
      d.tipoEntregaReposicao &&
      d.tipoEntregaReposicao !== "BEBIDA"
        ? d.tipoEntregaReposicao
        : d.letivo,
    ]),
  );
}

/**
 * Dois recebimentos e a baixa FEFO das entregas ja feitas. O primeiro recebimento e anterior
 * ao historico; o segundo traz um lote de Suco de uva que vence em 5 dias e um de Polvilho
 * que vence em 20 (com mais unidades do que o consumo previsto, para o aviso de perda).
 */
async function exemploEstoque(db: PrismaClient, usuarioId: string, hoje: DataISO) {
  const itens = await db.item.findMany({ orderBy: { nome: "asc" } });
  const fornecedor = await db.fornecedor.upsert({
    where: { nome: "Distribuidora Escolar (exemplo)" },
    update: {},
    create: { nome: "Distribuidora Escolar (exemplo)", contato: "Contato de exemplo" },
  });
  const entregas = await db.entrega.findMany({
    where: { status: "ENTREGUE", data: { lt: hoje } },
    orderBy: { data: "asc" },
  });
  const primeiraData = entregas[0]?.data ?? hoje;

  const recebimento1 = await db.recebimento.create({
    data: {
      data: somarDias(primeiraData, -3),
      fornecedorId: fornecedor.id,
      documento: `${MARCA}-NF 1021`,
      criadoPorId: usuarioId,
    },
  });
  // Primeiro lote: cobre todo o historico e o cardapio ja planejado, mais uma folga
  // variada. Folgas pequenas geram avisos de reposicao; nenhuma entrega fica sem estoque.
  const todas = await db.entrega.findMany({
    select: { data: true, itemPrincipalId: true, bebidaId: true },
  });
  const usos = new Map<string, number>();
  const usosAteDomingo = new Map<string, number>();
  const domingo = somarDias(inicioDaSemana(hoje), 6);
  for (const e of todas) {
    for (const id of [e.itemPrincipalId, e.bebidaId]) {
      usos.set(id, (usos.get(id) ?? 0) + 1);
      if (e.data <= domingo) usosAteDomingo.set(id, (usosAteDomingo.get(id) ?? 0) + 1);
    }
  }
  const folgas = [300, 900, 2400, 4800];
  for (const [i, item] of itens.entries()) {
    // Suco de uva cobre so ate o fim desta semana (com folga menor que um dia): a ruptura
    // cai no primeiro dia da semana seguinte e o aviso de reposicao aparece sempre.
    const quantidade =
      item.nome === ITEM_COM_RUPTURA
        ? (usosAteDomingo.get(item.id) ?? 0) * ALUNOS_POR_DIA + 100
        : (usos.get(item.id) ?? 0) * ALUNOS_POR_DIA + folgas[i % folgas.length];
    await criarLote(db, {
      recebimentoId: recebimento1.id,
      itemId: item.id,
      data: recebimento1.data,
      quantidade,
      validade: somarDias(hoje, 45 + (i % 4) * 30),
      custo: item.custoReferenciaCentavos,
      codigo: String(1100 + i),
      usuarioId,
    });
  }

  // Baixa FEFO de cada entrega ja feita, como o servico faz ao registrar a entrega. Uma
  // entrega em cada cinco teve quantidade real diferente da planejada (285 lanches e 290
  // bebidas de 300), para o historico e o "Resumo do mes" terem diferencas.
  for (const [i, entrega] of entregas.entries()) {
    const real =
      i % 5 === 2
        ? { principal: 285, bebida: 290 }
        : { principal: ALUNOS_POR_DIA, bebida: ALUNOS_POR_DIA };
    await db.entrega.update({
      where: { id: entrega.id },
      data: { quantidadePrincipal: real.principal, quantidadeBebida: real.bebida },
    });
    for (const [itemId, quantidade] of [
      [entrega.itemPrincipalId, real.principal],
      [entrega.bebidaId, real.bebida],
    ] as const) {
      const lotes = await saldosDoItem(db, itemId);
      const baixa = planejarBaixa(lotes, quantidade, entrega.data);
      if (!baixa.ok) continue;
      for (const parte of baixa.partes) {
        await db.movimentacaoEstoque.create({
          data: {
            loteId: parte.loteId,
            itemId,
            tipo: "SAIDA_ENTREGA",
            quantidade: -parte.quantidade,
            data: entrega.data,
            entregaId: entrega.id,
            usuarioId,
          },
        });
      }
    }
  }

  const recebimento2 = await db.recebimento.create({
    data: {
      data: somarDias(hoje, -6),
      fornecedorId: fornecedor.id,
      documento: `${MARCA}-NF 1187`,
      criadoPorId: usuarioId,
    },
  });
  const porNome = new Map(itens.map((i) => [i.nome, i]));
  const segundo: Array<[string, number, number, string]> = [
    ["Suco de uva", 180, 5, "2231"],
    ["Polvilho", 900, 20, "2232"],
    ["Pão com carne", 600, 6, "2233"],
  ];
  for (const [nomeItem, quantidade, dias, codigo] of segundo) {
    const item = porNome.get(nomeItem);
    if (!item) continue;
    await criarLote(db, {
      recebimentoId: recebimento2.id,
      itemId: item.id,
      data: recebimento2.data,
      quantidade,
      validade: somarDias(hoje, dias),
      custo: item.custoReferenciaCentavos + 10,
      codigo,
      usuarioId,
    });
  }
}

async function criarLote(
  db: PrismaClient,
  l: {
    recebimentoId: string;
    itemId: string;
    data: DataISO;
    quantidade: number;
    validade: DataISO;
    custo: number;
    codigo: string;
    usuarioId: string;
  },
) {
  const lote = await db.lote.create({
    data: {
      itemId: l.itemId,
      recebimentoId: l.recebimentoId,
      codigoLote: l.codigo,
      validade: l.validade,
      quantidadeRecebida: l.quantidade,
      custoUnitarioCentavos: l.custo,
    },
  });
  await db.movimentacaoEstoque.create({
    data: {
      loteId: lote.id,
      itemId: l.itemId,
      tipo: "ENTRADA",
      quantidade: l.quantidade,
      data: l.data,
      usuarioId: l.usuarioId,
    },
  });
}

async function saldosDoItem(db: PrismaClient, itemId: string): Promise<LoteSaldo[]> {
  const lotes = await db.lote.findMany({ where: { itemId } });
  const somas = await db.movimentacaoEstoque.groupBy({
    by: ["loteId"],
    where: { itemId },
    _sum: { quantidade: true },
  });
  const saldo = new Map(somas.map((s) => [s.loteId, s._sum.quantidade ?? 0]));
  return lotes.map((l) => ({
    id: l.id,
    validade: l.validade,
    saldo: saldo.get(l.id) ?? 0,
    custoUnitarioCentavos: l.custoUnitarioCentavos,
  }));
}

/** 3 ocorrencias da equipe e 25 avaliacoes de alunos (com prontuario) nas entregas recentes. */
async function exemploOcorrencias(db: PrismaClient, usuarioId: string, hoje: DataISO) {
  const entregas = await db.entrega.findMany({
    where: { status: "ENTREGUE", data: { lt: hoje } },
    include: { itemPrincipal: true, bebida: true },
    orderBy: { data: "desc" },
    take: 15,
  });
  if (entregas.length === 0) return;

  const equipe = [
    {
      tipo: "QUALIDADE" as const,
      gravidade: "ALTA" as const,
      texto: "12 pães chegaram com mofo. Separados e devolvidos ao fornecedor.",
      quantidadeAfetada: 12,
      status: "RESOLVIDA" as const,
      solucao: "Fornecedor repôs as unidades no dia seguinte.",
    },
    {
      tipo: "ATRASO" as const,
      gravidade: "MEDIA" as const,
      texto: "Entrega chegou 40 minutos depois do intervalo.",
      quantidadeAfetada: null,
      status: "EM_ANALISE" as const,
      solucao: null,
    },
    {
      tipo: "EMBALAGEM" as const,
      gravidade: "BAIXA" as const,
      texto: "Caixa de sucos com 6 unidades amassadas.",
      quantidadeAfetada: 6,
      status: "ABERTA" as const,
      solucao: null,
    },
  ];
  for (const [i, o] of equipe.entries()) {
    const entrega = entregas[(i * 3) % entregas.length];
    const lote = await db.lote.findFirst({
      where: { itemId: i === 0 ? entrega.itemPrincipalId : entrega.bebidaId },
      orderBy: { validade: "asc" },
    });
    await db.ocorrencia.create({
      data: {
        origem: "EQUIPE",
        data: entrega.data,
        entregaId: entrega.id,
        itemId: i === 0 ? entrega.itemPrincipalId : entrega.bebidaId,
        loteId: lote?.id,
        tipo: o.tipo,
        gravidade: o.gravidade,
        texto: o.texto,
        quantidadeAfetada: o.quantidadeAfetada,
        status: o.status,
        solucao: o.solucao,
        criadoPorId: usuarioId,
        ipHash: MARCA,
      },
    });
  }

  const aleatorio = criarAleatorio(11);
  const chips = ["Sabor", "Temperatura", "Quantidade", "Aparência", "Bebida"];
  const comentarios = [
    "O pão estava macio.",
    "O suco estava quente.",
    "Poderia ter mais recheio.",
    "Gostei bastante.",
    "",
    "",
  ];
  const turmas = ["1º A", "1º B", "2º A", "2º B", "3º A", "3º B"];
  // Prontuarios ficticios (CJ30xxxxx): gravados so como hash e cifra, como no envio real.
  // Sem os segredos no ambiente, as avaliacoes de exemplo ficam sem prontuario.
  let segredos: SegredosProntuario | null = null;
  try {
    segredos = segredosDoAmbiente();
  } catch {
    console.warn(
      "PRONTUARIO_PEPPER/PRONTUARIO_KEY ausentes: avaliacoes de exemplo sem prontuario.",
    );
  }
  for (let i = 0; i < 25; i++) {
    const entrega = entregas[i % Math.min(entregas.length, 8)];
    const nota = 1 + Math.floor(aleatorio() * 5);
    const marcados = chips.filter(() => aleatorio() < 0.3);
    await db.ocorrencia.create({
      data: {
        origem: "ALUNO",
        data: entrega.data,
        entregaId: entrega.id,
        itemId: entrega.itemPrincipalId,
        nota: Math.max(nota, i % 3 === 0 ? 3 : 1),
        aspectos: JSON.stringify(marcados),
        texto: comentarios[i % comentarios.length],
        turma: i % 4 === 0 ? null : turmas[i % turmas.length],
        status: "ABERTA",
        ipHash: MARCA,
        ...(segredos
          ? (() => {
              const prontuario = `CJ30${String(10_000 + i * 371).padStart(5, "0")}`;
              return {
                prontuarioHash: hashProntuario(prontuario, segredos),
                prontuarioCifrado: cifrarProntuario(prontuario, segredos),
                dataEnvio: entrega.data,
              };
            })()
          : {}),
      },
    });
  }
}

main().catch((erro: unknown) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
