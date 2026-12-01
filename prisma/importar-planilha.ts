// Importa a planilha de controle de estoque da cantina (aba "Estoque Diario", 2026) para o
// banco, como uso real: itens, lotes recebidos, saidas por dia ligadas a entregas do cardapio,
// sabados de reposicao, recesso de julho e ajustes onde a planilha marca o fim do produto.
//
// Fonte: planilha-alimentacao/estoque-diario-2026.json (extraido da planilha, sem interpretar).
// Uso: npm run db:importar-planilha
//
// Regras de interpretacao (a planilha e registro manual e tem inconsistencias):
// - Cada linha da planilha e um lote. Data do recebimento = primeiro dia de uso do lote.
// - So valem os dias ate ULTIMO_DIA (a planilha foi salva nesse dia; o resto e previsao).
// - Numero positivo = saida do dia. Zero ou celula vazia = nada saiu.
// - Numero negativo = correcao manual da planilha; nao vira movimento.
// - Texto com numero ("494 fim") = saida desse numero. Texto com "fim" = produto acabou:
//   o saldo que sobrar no sistema e zerado com um AJUSTE.
// - Se as saidas somam mais que a quantidade da linha, a quantidade recebida passa a ser a
//   soma das saidas (o saldo nunca fica negativo) e a diferenca fica na observacao.
// - Linha marcada "nao tem mais": o saldo que sobrar e zerado com AJUSTE no ultimo dia de uso.
// - Dias de lanche (seg, qua, sex): o lanche nao esta na planilha e a entrega usa um item
//   "nao registrado" (inativo, um por dia da semana para nao ferir a R4). Idem para biscoito e
//   bebida que faltem no dia.
//
// Roda de novo sem duplicar: apaga a importacao anterior (marcada) antes de recriar.

import "dotenv/config";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../src/generated/prisma/client";
import { CATALOGO_INICIAL } from "../src/domain/catalogo";
import { somarDias } from "../src/domain/datas";

const MARCA = "PLANILHA-2026";
const OBS_ENTREGA = "Importado da planilha de estoque 2026";
const ULTIMO_DIA = "2026-11-17";
const ARQUIVO = path.resolve("planilha-alimentacao", "estoque-diario-2026.json");

type Categoria = "LANCHE" | "BEBIDA" | "BISCOITO";

interface ItemNovo {
  nome: string;
  categoria: Categoria;
  compativelComLanche: boolean;
  ativo: boolean;
}

/** Produtos da planilha que nao existem no catalogo inicial. Custo desconhecido: 0. */
const ITENS_NOVOS: ItemNovo[] = [
  { nome: "Amendoim", categoria: "BISCOITO", compativelComLanche: true, ativo: true },
  { nome: "Cookie de cacau", categoria: "BISCOITO", compativelComLanche: true, ativo: true },
  { nome: "Cookie de maçã", categoria: "BISCOITO", compativelComLanche: true, ativo: true },
  { nome: "Barrinha de banana", categoria: "BISCOITO", compativelComLanche: true, ativo: true },
];

/** Itens das entregas cujo item a planilha nao registra. Inativos: nao entram no planejamento. */
const LANCHE_NAO_REGISTRADO: Record<number, string> = {
  1: "Lanche de segunda (não registrado)",
  3: "Lanche de quarta (não registrado)",
  5: "Lanche de sexta (não registrado)",
};
const BISCOITO_NAO_REGISTRADO = "Biscoito (não registrado)";
const BEBIDA_NAO_REGISTRADA = "Bebida (não registrada)";
const ITENS_NAO_REGISTRADOS: ItemNovo[] = [
  ...Object.values(LANCHE_NAO_REGISTRADO).map((nome) => ({
    nome,
    categoria: "LANCHE" as const,
    compativelComLanche: true,
    ativo: false,
  })),
  { nome: BISCOITO_NAO_REGISTRADO, categoria: "BISCOITO", compativelComLanche: true, ativo: false },
  { nome: BEBIDA_NAO_REGISTRADA, categoria: "BEBIDA", compativelComLanche: true, ativo: false },
];

interface Mapeamento {
  item: string;
  codigoLote: string;
  /** A linha diz "nao tem mais": o saldo restante e zerado. */
  acabou?: boolean;
  /** Contagem anotada no nome da linha (unidades), aplicada no ULTIMO_DIA. */
  contagem?: { unidades: number; texto: string };
}

/** Linha da planilha (nome exato) -> item do sistema. */
const MAPA: Record<string, Mapeamento> = {
  "SUCO DE MAÇÃ Tingah": { item: "Suco de maçã", codigoLote: "Tingah" },
  "SUCO DE LARANJA Tingah não tem mais": {
    item: "Suco de laranja",
    codigoLote: "Tingah (lote antigo)",
    acabou: true,
  },
  "SUCO DE UVA Tingah – tem 3 caixas só": {
    item: "Suco de uva",
    codigoLote: "Tingah",
    // Caixa de 27 unidades (as saidas da planilha andam em multiplos de 27).
    contagem: { unidades: 81, texto: "tem 3 caixas só (3 x 27 unidades)" },
  },
  "Muppy UVA – não tem mais": { item: "Suco de uva", codigoLote: "Muppy", acabou: true },
  "SUCO DE LARANJA Tingah": { item: "Suco de laranja", codigoLote: "Tingah" },
  "ÁGUA DE COCO": { item: "Água de coco", codigoLote: "Planilha" },
  "TODINHO pirakids – só da para 1 dia": { item: "Achocolatado", codigoLote: "Todinho Pirakids" },
  AMENDOIM: { item: "Amendoim", codigoLote: "Planilha" },
  "CHIPS DE BATATA DOCE": { item: "Salgadinho de batata-doce", codigoLote: "Planilha" },
  "COOKIE DE CACAU": { item: "Cookie de cacau", codigoLote: "Planilha" },
  "COOKIE DE MAÇÃ": { item: "Cookie de maçã", codigoLote: "Planilha" },
  "BISCOITO DE POLVILHO": { item: "Polvilho", codigoLote: "Planilha" },
  "BOLACHA DE MAIZENA – não tem mais": { item: "Maizena", codigoLote: "Planilha", acabou: true },
  "BOLACHA CREAM CRACKER LE PETIT": { item: "Cream Cracker", codigoLote: "Le Petit" },
  "BARRINHA DE BANANA – não tem mais": {
    item: "Barrinha de banana",
    codigoLote: "Planilha",
    acabou: true,
  },
};

interface LinhaPlanilha {
  produto: string;
  validade: string;
  quantidade: number;
  saidas: Record<string, number | string>;
}

interface Ajuste {
  data: string;
  quantidade: number;
  motivo: string;
}

interface LotePlanejado {
  linha: number;
  produto: string;
  mapa: Mapeamento;
  validade: string;
  recebido: number;
  dataRecebimento: string;
  saidas: Array<{ data: string; quantidade: number }>;
  ajustes: Ajuste[];
  notas: string[];
}

function diaDaSemana(data: string): number {
  return new Date(`${data}T12:00:00Z`).getUTCDay();
}

/** Le uma linha da planilha e decide recebido, saidas e ajustes do lote. */
function planejarLote(linha: LinhaPlanilha, indice: number): LotePlanejado {
  const mapa = MAPA[linha.produto];
  if (!mapa) throw new Error(`Produto da planilha sem mapeamento: "${linha.produto}"`);
  const notas: string[] = [];
  const saidas: Array<{ data: string; quantidade: number }> = [];
  const fins: string[] = [];

  for (const [data, valor] of Object.entries(linha.saidas).sort(([a], [b]) => a.localeCompare(b))) {
    if (data > ULTIMO_DIA) continue;
    if (typeof valor === "number") {
      if (valor > 0) saidas.push({ data, quantidade: Math.round(valor) });
      else if (valor < 0) notas.push(`correção ${valor} em ${data} não importada`);
      continue;
    }
    const numero = /^\s*(\d+)/.exec(valor);
    if (numero && Number(numero[1]) > 0) saidas.push({ data, quantidade: Number(numero[1]) });
    if (/fim/i.test(valor)) fins.push(data);
    if (!numero && !/fim/i.test(valor) && valor.trim()) {
      notas.push(`anotação "${valor.trim()}" em ${data} não importada`);
    }
  }

  const totalSaidas = saidas.reduce((s, x) => s + x.quantidade, 0);
  const recebido = Math.max(linha.quantidade, totalSaidas);
  if (recebido !== linha.quantidade) {
    notas.push(
      `planilha registra ${linha.quantidade} recebidos, mas as saídas somam ${totalSaidas}`,
    );
  }
  const dataRecebimento = saidas[0]?.data ?? Object.keys(linha.saidas).sort()[0] ?? ULTIMO_DIA;

  // Saldo dia a dia para calcular os ajustes.
  const ajustes: Ajuste[] = [];
  let saldo = recebido;
  for (const s of saidas) {
    saldo -= s.quantidade;
    if (fins.includes(s.data) && saldo > 0) {
      ajustes.push({
        data: s.data,
        quantidade: -saldo,
        motivo: `Planilha: produto marcado como fim em ${s.data}`,
      });
      saldo = 0;
    }
  }
  for (const f of fins) {
    if (saldo > 0 && !saidas.some((s) => s.data === f)) {
      ajustes.push({
        data: f,
        quantidade: -saldo,
        motivo: `Planilha: produto marcado como fim em ${f}`,
      });
      saldo = 0;
    }
  }
  if (mapa.acabou && saldo > 0) {
    const ultimo = saidas.at(-1)?.data ?? ULTIMO_DIA;
    ajustes.push({
      data: ultimo,
      quantidade: -saldo,
      motivo: "Planilha: produto marcado como não tem mais",
    });
    saldo = 0;
  }
  if (mapa.contagem && saldo > mapa.contagem.unidades) {
    ajustes.push({
      data: ULTIMO_DIA,
      quantidade: mapa.contagem.unidades - saldo,
      motivo: `Planilha: contagem anotada, ${mapa.contagem.texto}`,
    });
  }

  return {
    linha: indice + 2,
    produto: linha.produto,
    mapa,
    validade: linha.validade,
    recebido,
    dataRecebimento,
    saidas,
    ajustes,
    notas,
  };
}

function mediana(valores: number[]): number {
  const v = [...valores].sort((a, b) => a - b);
  if (v.length === 0) return 0;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("db:importar-planilha nao roda em producao.");
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL nao definida no .env");

  const fonte = JSON.parse(readFileSync(ARQUIVO, "utf-8")) as { produtos: LinhaPlanilha[] };
  const lotes = fonte.produtos.map(planejarLote);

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
    const admin = await db.usuario.findFirst({
      where: { papel: "ADMIN", ativo: true },
      orderBy: { criadoEm: "asc" },
    });
    if (!admin) throw new Error("Nenhum administrador ativo. Rode o seed antes (npm run db:seed).");

    const resumo = await db.$transaction(
      async (tx) => {
        // 1. Remove a importacao anterior.
        const anteriores = await tx.recebimento.findMany({
          where: { documento: { startsWith: MARCA } },
          select: { id: true },
        });
        const idsReceb = anteriores.map((r) => r.id);
        await tx.movimentacaoEstoque.deleteMany({
          where: { lote: { recebimentoId: { in: idsReceb } } },
        });
        await tx.movimentacaoEstoque.deleteMany({
          where: { entrega: { observacao: OBS_ENTREGA } },
        });
        await tx.lote.deleteMany({ where: { recebimentoId: { in: idsReceb } } });
        await tx.recebimento.deleteMany({ where: { id: { in: idsReceb } } });
        await tx.entrega.deleteMany({ where: { observacao: OBS_ENTREGA } });

        // 2. Itens: catalogo inicial, produtos novos da planilha e itens "nao registrado".
        for (const item of CATALOGO_INICIAL) {
          await tx.item.upsert({ where: { nome: item.nome }, update: {}, create: item });
        }
        for (const item of [...ITENS_NOVOS, ...ITENS_NAO_REGISTRADOS]) {
          await tx.item.upsert({
            where: { nome: item.nome },
            update: {},
            create: { ...item, unidade: "UNIDADE", custoReferenciaCentavos: 0 },
          });
        }
        const itens = await tx.item.findMany();
        const porNome = new Map(itens.map((i) => [i.nome, i]));
        const item = (nome: string) => {
          const i = porNome.get(nome);
          if (!i) throw new Error(`Item nao encontrado: ${nome}`);
          return i;
        };

        // 3. Saidas por dia, para montar as entregas.
        const porDia = new Map<string, Array<{ lote: LotePlanejado; quantidade: number }>>();
        for (const lote of lotes) {
          for (const s of lote.saidas) {
            porDia.set(s.data, [...(porDia.get(s.data) ?? []), { lote, quantidade: s.quantidade }]);
          }
        }

        // 4. Calendario: recesso de julho (sem distribuicao de 08/07 a 28/07) e sabados de
        // reposicao com distribuicao. Nao sobrescreve dias ja cadastrados.
        for (let d = "2026-07-08"; d <= "2026-07-28"; d = somarDias(d, 1)) {
          const dia = diaDaSemana(d);
          if (dia === 0 || dia === 6) continue;
          await tx.diaLetivo.upsert({
            where: { data: d },
            update: {},
            create: { data: d, letivo: false, tipo: "RECESSO", observacao: "Recesso escolar" },
          });
        }
        const naoLetivos = new Map(
          (await tx.diaLetivo.findMany({ where: { letivo: false } })).map((d) => [d.data, d]),
        );
        for (const data of porDia.keys()) {
          if (diaDaSemana(data) === 6) {
            await tx.diaLetivo.upsert({
              where: { data },
              update: { letivo: true, tipo: "REPOSICAO", tipoEntregaReposicao: "BISCOITO" },
              create: {
                data,
                letivo: true,
                tipo: "REPOSICAO",
                tipoEntregaReposicao: "BISCOITO",
                observacao: "Reposição",
              },
            });
          }
        }

        // 5. Entregas (uma por dia com saida), status ENTREGUE.
        const conflitos = await tx.entrega.findMany({
          where: { data: { in: [...porDia.keys()] } },
          select: { data: true },
        });
        if (conflitos.length > 0) {
          throw new Error(
            `Ja existem entregas nestas datas: ${conflitos.map((c) => c.data).join(", ")}. ` +
              "Apague-as no Cardapio ou rode npm run db:zerar -- --confirmar antes.",
          );
        }
        const entregaDoDia = new Map<string, string>();
        const avisos: string[] = [];
        for (const [data, saidasDia] of [...porDia.entries()].sort(([a], [b]) =>
          a.localeCompare(b),
        )) {
          if (naoLetivos.has(data)) avisos.push(`${data} está no calendário como não letivo`);
          const dia = diaDaSemana(data);
          const maior = (categoria: Categoria) => {
            const doTipo = saidasDia.filter((s) => item(s.lote.mapa.item).categoria === categoria);
            const total = doTipo.reduce((t, s) => t + s.quantidade, 0);
            const principal = [...doTipo].sort((a, b) => b.quantidade - a.quantidade)[0];
            return { item: principal ? item(principal.lote.mapa.item) : null, total };
          };
          const biscoito = maior("BISCOITO");
          const bebida = maior("BEBIDA");
          const diaDeLanche = dia === 1 || dia === 3 || dia === 5;
          const principal = diaDeLanche
            ? item(LANCHE_NAO_REGISTRADO[dia])
            : (biscoito.item ?? item(BISCOITO_NAO_REGISTRADO));
          const criada = await tx.entrega.create({
            data: {
              data,
              itemPrincipalId: principal.id,
              bebidaId: (bebida.item ?? item(BEBIDA_NAO_REGISTRADA)).id,
              status: "ENTREGUE",
              quantidadePrincipal: !diaDeLanche && biscoito.total > 0 ? biscoito.total : null,
              quantidadeBebida: bebida.total > 0 ? bebida.total : null,
              observacao: OBS_ENTREGA,
              criadoPorId: admin.id,
            },
          });
          entregaDoDia.set(data, criada.id);
        }

        // 6. Recebimentos, lotes e movimentacoes.
        let movimentos = 0;
        for (const lote of lotes) {
          const doItem = item(lote.mapa.item);
          const receb = await tx.recebimento.create({
            data: {
              data: lote.dataRecebimento,
              documento: `${MARCA} linha ${lote.linha}`,
              observacao: [`Planilha: ${lote.produto}`, ...lote.notas].join(". "),
              criadoPorId: admin.id,
            },
          });
          const criado = await tx.lote.create({
            data: {
              itemId: doItem.id,
              recebimentoId: receb.id,
              codigoLote: lote.mapa.codigoLote,
              validade: lote.validade,
              quantidadeRecebida: lote.recebido,
              custoUnitarioCentavos: 0,
            },
          });
          const base = { loteId: criado.id, itemId: doItem.id, usuarioId: admin.id };
          await tx.movimentacaoEstoque.create({
            data: {
              ...base,
              tipo: "ENTRADA",
              quantidade: lote.recebido,
              data: lote.dataRecebimento,
            },
          });
          for (const s of lote.saidas) {
            await tx.movimentacaoEstoque.create({
              data: {
                ...base,
                tipo: "SAIDA_ENTREGA",
                quantidade: -s.quantidade,
                data: s.data,
                entregaId: entregaDoDia.get(s.data),
              },
            });
          }
          for (const a of lote.ajustes) {
            await tx.movimentacaoEstoque.create({
              data: {
                ...base,
                tipo: "AJUSTE",
                quantidade: a.quantidade,
                data: a.data,
                motivo: a.motivo,
              },
            });
          }
          movimentos += 1 + lote.saidas.length + lote.ajustes.length;
        }

        // 7. Configuracao: alunos atendidos por dia = mediana das bebidas entregues.
        const bebidasPorDia = [...porDia.values()]
          .map((s) =>
            s
              .filter((x) => item(x.lote.mapa.item).categoria === "BEBIDA")
              .reduce((t, x) => t + x.quantidade, 0),
          )
          .filter((n) => n > 0);
        const alunos = mediana(bebidasPorDia);
        await tx.configuracao.upsert({
          where: { id: 1 },
          update: { alunosAtendidosPorDia: alunos },
          create: { id: 1, alunosAtendidosPorDia: alunos },
        });

        await tx.auditoria.create({
          data: {
            usuarioId: admin.id,
            acao: "importar_planilha",
            alvo: "estoque",
            detalhes: `${lotes.length} lotes, ${entregaDoDia.size} entregas, ${movimentos} movimentações`,
          },
        });

        return { entregas: entregaDoDia.size, movimentos, alunos, avisos };
      },
      { timeout: 60_000 },
    );

    console.log(
      `Importados ${lotes.length} lotes, ${resumo.entregas} entregas e ${resumo.movimentos} movimentações.`,
    );
    console.log(`Alunos atendidos por dia (mediana das bebidas): ${resumo.alunos}.`);
    for (const lote of lotes) {
      const saldo =
        lote.recebido -
        lote.saidas.reduce((s, x) => s + x.quantidade, 0) +
        lote.ajustes.reduce((s, x) => s + x.quantidade, 0);
      console.log(
        `  ${lote.mapa.item} [${lote.mapa.codigoLote}] recebido ${lote.recebido}, saldo ${saldo}, validade ${lote.validade}` +
          (lote.notas.length ? ` (${lote.notas.join("; ")})` : ""),
      );
    }
    for (const a of resumo.avisos) console.warn(`Aviso: ${a}`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((erro: unknown) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
