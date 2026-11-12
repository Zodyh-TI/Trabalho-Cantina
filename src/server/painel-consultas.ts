import "server-only";
import { ultimoDiaLetivoAntes } from "@/domain/ano-letivo";
import { hojeNaEscola, somarDias, type DataISO } from "@/domain/datas";
import type { Categoria } from "@/domain/menu-rules";
import { db } from "@/lib/db";
import { carregarCalendario, carregarConfiguracao, entregasEntre, resumoDoAno } from "./consultas";
import { contarAlertasEstoque } from "./estoque-consultas";

export type ModoGasto = "consumo" | "compras";

export interface MesGasto {
  /** "aaaa-mm" */
  mes: string;
  porCategoria: Record<Categoria, number>;
  total: number;
  /** So no mes atual (consumo): custo do cardapio planejado ate o fim do mes. */
  projecao: number;
  atual: boolean;
}

const VAZIO = (): Record<Categoria, number> => ({ LANCHE: 0, BEBIDA: 0, BISCOITO: 0 });

function mesesEntre(inicio: DataISO, fim: DataISO): string[] {
  const meses: string[] = [];
  let [a, m] = inicio.slice(0, 7).split("-").map(Number);
  const [af, mf] = fim.slice(0, 7).split("-").map(Number);
  while (a < af || (a === af && m <= mf)) {
    meses.push(`${a}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      a += 1;
    }
  }
  return meses;
}

type LinhaSql = { mes: string; categoria: Categoria; total: number | bigint | null };

/**
 * Gastos por mes e categoria, em centavos, somados no banco.
 * Consumo: custo do que foi entregue (quantidade baixada x custo de cada lote, liquido de
 * estornos). Compras: recebimentos (menos estornos de recebimento) mais as cobrancas
 * antigas da aba Fornecedores.
 */
export async function gastosPorMes(
  inicio: DataISO,
  fim: DataISO,
  modo: ModoGasto,
  hoje: DataISO = hojeNaEscola(),
): Promise<MesGasto[]> {
  let linhas: LinhaSql[];
  if (modo === "consumo") {
    linhas = await db.$queryRaw<LinhaSql[]>`
      SELECT substr(m."data", 1, 7) AS mes, i."categoria" AS categoria,
             SUM(-m."quantidade" * l."custoUnitarioCentavos") AS total
      FROM "MovimentacaoEstoque" m
      JOIN "Lote" l ON l."id" = m."loteId"
      JOIN "Item" i ON i."id" = m."itemId"
      WHERE m."entregaId" IS NOT NULL
        AND m."tipo" IN ('SAIDA_ENTREGA', 'ESTORNO')
        AND m."data" BETWEEN ${inicio} AND ${fim}
      GROUP BY substr(m."data", 1, 7), i."categoria"`;
  } else {
    const [recebidos, antigas] = await Promise.all([
      db.$queryRaw<LinhaSql[]>`
        SELECT substr(m."data", 1, 7) AS mes, i."categoria" AS categoria,
               SUM(m."quantidade" * l."custoUnitarioCentavos") AS total
        FROM "MovimentacaoEstoque" m
        JOIN "Lote" l ON l."id" = m."loteId"
        JOIN "Item" i ON i."id" = m."itemId"
        WHERE (m."tipo" = 'ENTRADA' OR (m."tipo" = 'ESTORNO' AND m."entregaId" IS NULL))
          AND m."data" BETWEEN ${inicio} AND ${fim}
        GROUP BY substr(m."data", 1, 7), i."categoria"`,
      db.$queryRaw<LinhaSql[]>`
        SELECT substr(c."data", 1, 7) AS mes, i."categoria" AS categoria,
               SUM(c."quantidade" * c."precoUnitarioCentavos") AS total
        FROM "Compra" c
        JOIN "Item" i ON i."id" = c."itemId"
        WHERE c."data" BETWEEN ${inicio} AND ${fim}
        GROUP BY substr(c."data", 1, 7), i."categoria"`,
    ]);
    linhas = [...recebidos, ...antigas];
  }

  const mesAtual = hoje.slice(0, 7);
  const meses = new Map(
    mesesEntre(inicio, fim).map((mes) => [
      mes,
      { mes, porCategoria: VAZIO(), total: 0, projecao: 0, atual: mes === mesAtual },
    ]),
  );
  for (const l of linhas) {
    const alvo = meses.get(l.mes);
    if (!alvo) continue;
    const valor = Number(l.total ?? 0);
    alvo.porCategoria[l.categoria] += valor;
    alvo.total += valor;
  }

  // Projecao do mes atual (consumo): o que falta entregar no mes, pelo cardapio planejado.
  const atual = meses.get(mesAtual);
  if (atual && modo === "consumo") {
    const [a, m] = mesAtual.split("-").map(Number);
    const fimMes = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
    const [config, planejadas] = await Promise.all([
      carregarConfiguracao(),
      db.entrega.findMany({
        where: { data: { gte: hoje, lte: fimMes }, status: "PLANEJADA" },
        include: { itemPrincipal: true, bebida: true },
      }),
    ]);
    for (const e of planejadas) {
      const q = e.quantidade ?? config.alunosAtendidosPorDia;
      atual.projecao +=
        q * (e.itemPrincipal.custoReferenciaCentavos + e.bebida.custoReferenciaCentavos);
    }
  }
  return [...meses.values()];
}

/** Numeros ao lado do grafico: gasto do mes, variacao e custo medio por aluno por dia letivo. */
export function resumoGastos(meses: MesGasto[], refeicoes: number, consumoTotal: number) {
  const i = meses.findIndex((m) => m.atual);
  const atual = i >= 0 ? meses[i].total : 0;
  const anterior = i > 0 ? meses[i - 1].total : 0;
  return {
    mesAtual: atual,
    variacao: anterior > 0 ? Math.round(((atual - anterior) / anterior) * 1000) / 10 : null,
    custoPorAluno: refeicoes > 0 ? Math.round(consumoTotal / refeicoes) : null,
  };
}

/** Cards novos e grafico de gastos do Painel. */
export async function extrasPainel(hoje: DataISO = hojeNaEscola(), modo: ModoGasto = "consumo") {
  const [ano, alertas, config] = await Promise.all([
    resumoDoAno(hoje),
    contarAlertasEstoque(hoje),
    carregarConfiguracao(),
  ]);

  // Ultima entrega: o ultimo dia letivo antes de hoje (numa segunda, a sexta).
  const calendario = await carregarCalendario(somarDias(hoje, -40), hoje);
  const dia = ultimoDiaLetivoAntes(hoje, calendario, somarDias(hoje, -40));
  const ultima = dia ? ((await entregasEntre(dia, dia))[0] ?? null) : null;

  const inicio = ano?.ano.inicio ?? `${hoje.slice(0, 4)}-01-01`;
  const fim = ano?.ano.fim ?? `${hoje.slice(0, 4)}-12-31`;
  const [meses, consumo, entregues] = await Promise.all([
    gastosPorMes(inicio, fim, modo, hoje),
    modo === "consumo" ? null : gastosPorMes(inicio, fim, "consumo", hoje),
    db.entrega.findMany({
      where: { status: "ENTREGUE", data: { gte: inicio, lte: fim } },
      select: { quantidade: true },
    }),
  ]);
  const consumoTotal = (consumo ?? meses).reduce((s, m) => s + m.total, 0);
  // Proximas entregas: ate domingo (Semana) ou ate o fim do mes (Mes).
  const [a, mm] = hoje.split("-").map(Number);
  const fimMes = new Date(Date.UTC(a, mm, 0)).toISOString().slice(0, 10);
  const domingo = somarDias(hoje, (7 - new Date(`${hoje}T00:00:00Z`).getUTCDay()) % 7);
  const proximas = (await entregasEntre(hoje, fimMes > domingo ? fimMes : domingo)).filter(
    (e) => e.status !== "CANCELADA",
  );
  const refeicoes = entregues.reduce(
    (s, e) => s + (e.quantidade ?? config.alunosAtendidosPorDia),
    0,
  );

  return {
    ultimaEntrega: dia
      ? {
          data: dia,
          entrega: ultima
            ? {
                principal: ultima.itemPrincipal?.nome ?? "",
                bebida: ultima.bebida?.nome ?? "",
                status: ultima.status,
                quantidade: ultima.quantidade ?? config.alunosAtendidosPorDia,
              }
            : null,
        }
      : null,
    ano: ano ? { resumo: ano.resumo } : null,
    alertas: { total: alertas.total, reposicao: alertas.reposicao, validade: alertas.validade },
    gastos: { modo, meses, resumo: resumoGastos(meses, refeicoes, consumoTotal) },
    proximasSemana: proximas.filter((e) => e.data <= domingo),
    proximasMes: proximas.filter((e) => e.data <= fimMes),
  };
}
