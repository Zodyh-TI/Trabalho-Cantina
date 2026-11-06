import { dataPorExtenso, hojeNaEscola, saudacao } from "@/domain/datas";
import { CabecalhoPagina } from "@/components/ui/CabecalhoPagina";
import { exigirSessao } from "@/server/sessao-atual";

export const metadata = { title: "Painel" };

export default async function PaginaPainel() {
  const { usuario } = await exigirSessao();
  const primeiroNome = usuario.nome.split(" ")[0];
  return (
    <CabecalhoPagina
      titulo={`${saudacao()}, ${primeiroNome}`}
      subtitulo={dataPorExtenso(hojeNaEscola())}
    />
  );
}
