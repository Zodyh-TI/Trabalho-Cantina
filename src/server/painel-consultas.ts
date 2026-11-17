import "server-only";
import { ultimoDiaLetivoAntes } from "@/domain/ano-letivo";
import { hojeNaEscola, somarDias, type DataISO } from "@/domain/datas";
import {
  montarResumoMes,
  periodosDoMes,
  type CategoriaGasto,
  type PeriodoMes,
  type ResumoMes,
} from "@/domain/resumo-mes";
import { db } from "@/lib/db";
import { carregarCalendario, carregarConfiguracao, entregasEntre, resumoDoAno } from "./consultas";
import { contarAlertasEstoque } from "./estoque-consultas";

type LinhaSql = { categoria: CategoriaGasto; total: number | bigint | null };

/**
 * Numeros de um periodo para o "Resumo do mes": custo do que foi entregue (quantidade
 * baixada x custo de cada lote, liquido de estornos), entregas feitas e planejadas e
 * quantidades entregue x planejada. Somado no banco.
 */
async function periodoMes(
  inicio: DataISO,
  fim: DataISO,
  fimMes: DataISO,
  alunosPorDia: number,
): Promise<PeriodoMes> {
  const [linhas, entregues, planejadas] = await Promise.all([
    db.$queryRaw<LinhaSql[]>`
      SELECT i."categoria" AS categoria, SUM(-m."quantidade" * l."custoUnitarioCentavos") AS total
      FROM "MovimentacaoEstoque" m
      JOIN "Lote" l ON l."id" = m."loteId"
      JOIN "Item" i ON i."id" = m."itemId"
      WHERE m."entregaId" IS NOT NULL
        AND m."tipo" IN ('SAIDA_ENTREGA', 'ESTORNO')
        AND m."data" BETWEEN ${inicio} AND ${fim}
      GROUP BY i."categoria"`,
    db.entrega.findMany({
      where: { status: "ENTREGUE", data: { gte: inicio, lte: fim } },
      select: { quantidade: true, quantidadePrincipal: true },
    }),
    db.entrega.count({
      where: { status: { not: "CANCELADA" }, data: { gte: inicio, lte: fimMes } },
    }),
  ]);
  const gastoPorCategoria: Record<CategoriaGasto, number> = { LANCHE: 0, BEBIDA: 0, BISCOITO: 0 };
  for (const l of linhas) gastoPorCategoria[l.categoria] += Number(l.total ?? 0);
  return {
    gastoPorCategoria,
    entregues: entregues.length,
    planejadas,
    quantidadeEntregue: entregues.reduce(
      (s, e) => s + (e.quantidadePrincipal ?? e.quantidade ?? alunosPorDia),
      0,
    ),
    quantidadePlanejada: entregues.reduce((s, e) => s + (e.quantidade ?? alunosPorDia), 0),
  };
}

/** "Resumo do mes" do Painel, com a variacao em relacao ao mesmo periodo do mes anterior. */
export async function resumoDoMes(hoje: DataISO = hojeNaEscola()): Promise<ResumoMes> {
  const { alunosAtendidosPorDia } = await carregarConfiguracao();
  const { atual, anterior } = periodosDoMes(hoje);
  const [a, b] = await Promise.all([
    periodoMes(atual.inicio, atual.fim, atual.fimMes, alunosAtendidosPorDia),
    periodoMes(anterior.inicio, anterior.fim, anterior.fimMes, alunosAtendidosPorDia),
  ]);
  return montarResumoMes(a, b);
}

/** Cards e "Resumo do mes" do Painel. */
export async function extrasPainel(hoje: DataISO = hojeNaEscola()) {
  const [ano, alertas, config] = await Promise.all([
    resumoDoAno(hoje),
    contarAlertasEstoque(hoje),
    carregarConfiguracao(),
  ]);

  // Ultima entrega: o ultimo dia letivo antes de hoje (numa segunda, a sexta).
  const calendario = await carregarCalendario(somarDias(hoje, -40), hoje);
  const dia = ultimoDiaLetivoAntes(hoje, calendario, somarDias(hoje, -40));
  const ultima = dia ? ((await entregasEntre(dia, dia))[0] ?? null) : null;

  const resumoMes = await resumoDoMes(hoje);
  // Proximas entregas: ate domingo (Semana) ou ate o fim do mes (Mes).
  const [a, mm] = hoje.split("-").map(Number);
  const fimMes = new Date(Date.UTC(a, mm, 0)).toISOString().slice(0, 10);
  const domingo = somarDias(hoje, (7 - new Date(`${hoje}T00:00:00Z`).getUTCDay()) % 7);
  const proximas = (await entregasEntre(hoje, fimMes > domingo ? fimMes : domingo)).filter(
    (e) => e.status !== "CANCELADA",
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
                // Entregue: a quantidade realmente entregue; senao, a planejada.
                quantidade:
                  (ultima.status === "ENTREGUE" ? ultima.quantidadePrincipal : null) ??
                  ultima.quantidade ??
                  config.alunosAtendidosPorDia,
              }
            : null,
        }
      : null,
    ano: ano ? { resumo: ano.resumo } : null,
    alertas: { total: alertas.total, reposicao: alertas.reposicao, validade: alertas.validade },
    resumoMes,
    proximasSemana: proximas.filter((e) => e.data <= domingo),
    proximasMes: proximas.filter((e) => e.data <= fimMes),
  };
}
