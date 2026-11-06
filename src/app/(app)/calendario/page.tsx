import { CalendarioMes } from "@/components/features/CalendarioMes";
import { diasDoMes, hojeNaEscola } from "@/domain/datas";
import { carregarDiasLetivos, entregasEntre } from "@/server/consultas";
import { exigirSessao } from "@/server/sessao-atual";

export const metadata = { title: "Calendário" };

export default async function PaginaCalendario({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  await exigirSessao();
  const { mes } = await searchParams;
  const hoje = hojeNaEscola();
  const valido = mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? mes : hoje.slice(0, 7);
  const [ano, numeroMes] = valido.split("-").map(Number);
  const dias = diasDoMes(ano, numeroMes);
  const inicio = dias[0];
  const fim = dias[dias.length - 1];

  const [registros, entregas] = await Promise.all([
    carregarDiasLetivos(inicio, fim),
    entregasEntre(inicio, fim),
  ]);

  return (
    <CalendarioMes
      ano={ano}
      mes={numeroMes}
      hoje={hoje}
      registros={registros.map((r) => ({
        data: r.data,
        letivo: r.letivo,
        observacao: r.observacao,
      }))}
      entregas={entregas.map((e) => ({
        data: e.data,
        status: e.status,
        resumo: `${e.itemPrincipal?.nome} + ${e.bebida?.nome}`,
      }))}
    />
  );
}
