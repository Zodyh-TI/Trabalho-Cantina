import { Painel } from "@/components/features/Painel";
import { dataPorExtenso, hojeNaEscola, saudacao } from "@/domain/datas";
import { dadosPainel } from "@/server/consultas";
import { exigirSessao } from "@/server/sessao-atual";

export const metadata = { title: "Painel" };

export default async function PaginaPainel() {
  const { usuario } = await exigirSessao();
  const hoje = hojeNaEscola();
  const dados = await dadosPainel(hoje);
  const primeiroNome = usuario.nome.split(" ")[0];

  return (
    <Painel
      dados={dados}
      titulo={`${saudacao()}, ${primeiroNome}`}
      subtitulo={dataPorExtenso(hoje)}
    />
  );
}
