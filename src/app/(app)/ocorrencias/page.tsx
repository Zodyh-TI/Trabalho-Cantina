import { Ocorrencias } from "@/components/features/ocorrencias/Ocorrencias";
import { resumoOcorrencias } from "@/domain/ocorrencias";
import { hojeNaEscola } from "@/domain/datas";
import { db } from "@/lib/db";
import { lerFiltro, listarOcorrencias, paraResumo } from "@/server/ocorrencias-service";
import { exigirSessao } from "@/server/sessao-atual";

export const metadata = { title: "Ocorrências" };

/** Ocorrencias da equipe e avaliacoes dos alunos, juntas, com filtros na URL. */
export default async function PaginaOcorrencias({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { usuario } = await exigirSessao();
  const hoje = hojeNaEscola();
  const filtro = lerFiltro(await searchParams, hoje);
  const [lista, itens] = await Promise.all([
    // Prontuario completo so para admin; operador ve mascarado (CJ30•••45).
    listarOcorrencias(filtro, true, usuario.papel === "ADMIN" ? "ADMIN" : "OPERADOR"),
    db.item.findMany({ select: { id: true, nome: true }, orderBy: { nome: "asc" } }),
  ]);
  return (
    <Ocorrencias
      hoje={hoje}
      admin={usuario.papel === "ADMIN"}
      filtro={filtro}
      lista={lista}
      resumo={resumoOcorrencias(paraResumo(lista))}
      itens={itens}
    />
  );
}
