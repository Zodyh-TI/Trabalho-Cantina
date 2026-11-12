import { CalendarioMes } from "@/components/features/CalendarioMes";
import { diasDoMes, hojeNaEscola } from "@/domain/datas";
import { carregarDiasLetivos, entregasEntre, resumoDoAno } from "@/server/consultas";
import { exigirSessao } from "@/server/sessao-atual";

export const metadata = { title: "Calendário" };

export default async function PaginaCalendario({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const { usuario } = await exigirSessao();
  const { mes } = await searchParams;
  const hoje = hojeNaEscola();
  const valido = mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? mes : hoje.slice(0, 7);
  const [ano, numeroMes] = valido.split("-").map(Number);
  const dias = diasDoMes(ano, numeroMes);
  const inicio = dias[0];
  const fim = dias[dias.length - 1];

  const [registros, entregas, letivoAtual] = await Promise.all([
    carregarDiasLetivos(inicio, fim),
    entregasEntre(inicio, fim),
    resumoDoAno(hoje),
  ]);

  return (
    <CalendarioMes
      ano={ano}
      mes={numeroMes}
      hoje={hoje}
      registros={registros.map((r) => ({
        data: r.data,
        letivo: r.letivo,
        tipo: r.tipo,
        observacao: r.observacao,
        tipoEntregaReposicao:
          r.tipoEntregaReposicao === "LANCHE" || r.tipoEntregaReposicao === "BISCOITO"
            ? r.tipoEntregaReposicao
            : null,
      }))}
      podeEditar={usuario.papel === "ADMIN"}
      anoLetivo={
        letivoAtual
          ? { inicio: letivoAtual.ano.inicio, fim: letivoAtual.ano.fim, resumo: letivoAtual.resumo }
          : null
      }
      entregas={entregas.map((e) => ({
        data: e.data,
        status: e.status,
        resumo: `${e.itemPrincipal?.nome} + ${e.bebida?.nome}`,
      }))}
    />
  );
}
