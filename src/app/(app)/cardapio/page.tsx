import { WeekPlanner } from "@/components/features/WeekPlanner";
import { ehDataISO, hojeNaEscola, inicioDaSemana, somarDias } from "@/domain/datas";
import {
  carregarCalendario,
  carregarDiasLetivos,
  carregarItens,
  carregarOpcoesRegras,
  entregasEntre,
} from "@/server/consultas";
import { exigirSessao } from "@/server/sessao-atual";

export const metadata = { title: "Cardápio" };

export default async function PaginaCardapio({
  searchParams,
}: {
  searchParams: Promise<{ semana?: string; gerar?: string }>;
}) {
  await exigirSessao();
  const params = await searchParams;
  const hoje = hojeNaEscola();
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
    />
  );
}
