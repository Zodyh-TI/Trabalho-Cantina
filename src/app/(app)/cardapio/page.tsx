import { MonthPlanner } from "@/components/features/MonthPlanner";
import { VisaoCardapio } from "@/components/features/VisaoCardapio";
import { WeekPlanner } from "@/components/features/WeekPlanner";
import { CabecalhoPagina } from "@/components/ui/CabecalhoPagina";
import { semanasDoMes } from "@/domain/cardapio-mes";
import { ehDataISO, hojeNaEscola, inicioDaSemana, somarDias } from "@/domain/datas";
import { avisoCatalogo } from "@/domain/menu-rules";
import { db } from "@/lib/db";
import {
  carregarCalendario,
  carregarConfiguracao,
  carregarDiasLetivos,
  carregarItens,
  carregarOpcoesRegras,
  entregasEntre,
} from "@/server/consultas";
import { exigirSessao } from "@/server/sessao-atual";

export const metadata = { title: "Cardápio" };

/**
 * Cardapio. Visao padrao "Mes" (Semana 1 a 4, e 5); "Semana" quando a URL pede uma semana
 * (?semana=aaaa-mm-dd) ou ?visao=semana.
 */
export default async function PaginaCardapio({
  searchParams,
}: {
  searchParams: Promise<{ semana?: string; gerar?: string; visao?: string; mes?: string }>;
}) {
  await exigirSessao();
  const params = await searchParams;
  const hoje = hojeNaEscola();
  const semanal =
    params.visao === "semana" || (params.semana !== undefined && params.visao !== "mes");

  if (semanal) {
    const base = params.semana && ehDataISO(params.semana) ? params.semana : hoje;
    const segunda = inicioDaSemana(base);
    const domingo = somarDias(segunda, 6);
    const [itens, calendario, dias, entregas, opcoes] = await Promise.all([
      carregarItens({ incluirInativos: true }),
      carregarCalendario(segunda, domingo),
      carregarDiasLetivos(segunda, domingo),
      entregasEntre(segunda, domingo),
      carregarOpcoesRegras(),
    ]);
    const observacoes = Object.fromEntries(
      dias.filter((d) => d.observacao).map((d) => [d.data, d.observacao!]),
    );
    return (
      <WeekPlanner
        key={segunda}
        segunda={segunda}
        hoje={hoje}
        itens={itens}
        calendario={calendario}
        observacoes={observacoes}
        entregas={entregas}
        opcoes={opcoes}
        gerarAoAbrir={params.gerar === "1"}
        seletorVisao={<VisaoCardapio visao="semana" semana={segunda} />}
      />
    );
  }

  const mesValido =
    params.mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.mes) ? params.mes : hoje.slice(0, 7);
  const [ano, mes] = mesValido.split("-").map(Number);
  const primeiro = `${mesValido}-01`;
  // Semanas que cruzam o mes: a busca cobre uma semana antes e depois.
  const inicio = somarDias(inicioDaSemana(primeiro), -7);
  const fim = somarDias(primeiro, 45);
  const [itens, calendario, dias, opcoes, config, saldos] = await Promise.all([
    carregarItens({ incluirInativos: true }),
    carregarCalendario(inicio, fim),
    carregarDiasLetivos(inicio, fim),
    carregarOpcoesRegras(),
    carregarConfiguracao(),
    db.movimentacaoEstoque.groupBy({ by: ["itemId"], _sum: { quantidade: true } }),
  ]);
  const semanas = semanasDoMes(ano, mes, calendario);
  const de = semanas[0]?.segunda ?? primeiro;
  const ate = semanas.length ? somarDias(semanas[semanas.length - 1].segunda, 6) : primeiro;
  const entregas = await entregasEntre(de, ate);
  const observacoes = Object.fromEntries(
    dias.filter((d) => d.observacao).map((d) => [d.data, d.observacao!]),
  );

  return (
    <>
      <CabecalhoPagina
        titulo="Cardápio"
        subtitulo="Programação do mês por semana"
        acoes={<VisaoCardapio visao="mes" mes={mesValido} />}
      />
      <MonthPlanner
        key={mesValido}
        ano={ano}
        mes={mes}
        hoje={hoje}
        calendario={calendario}
        observacoes={observacoes}
        itens={itens}
        entregas={entregas
          .filter((e) => e.itemPrincipal && e.bebida)
          .map((e) => ({
            data: e.data,
            itemPrincipalId: e.itemPrincipal!.id,
            bebidaId: e.bebida!.id,
            status: e.status,
          }))}
        opcoes={opcoes}
        saldos={Object.fromEntries(saldos.map((s) => [s.itemId, s._sum.quantidade ?? 0]))}
        alunosPorDia={config.alunosAtendidosPorDia}
        aviso={avisoCatalogo(itens)}
      />
    </>
  );
}
