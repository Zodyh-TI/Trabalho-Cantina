import { AvaliacaoForm } from "@/components/features/AvaliacaoForm";
import { dataPorExtenso, hojeNaEscola } from "@/domain/datas";
import { gerarToken, lancheParaAvaliar } from "@/server/avaliacao-service";
import { carregarConfiguracao } from "@/server/consultas";

export const metadata = { title: "Avalie o lanche" };

/** Avaliacao do lanche pelo aluno (com prontuario), aberta por QR code. Sem login. */
export default async function PaginaAvaliacao() {
  const hoje = hojeNaEscola();
  const [lanche, config] = await Promise.all([lancheParaAvaliar(hoje), carregarConfiguracao()]);
  return (
    <AvaliacaoForm
      data={dataPorExtenso(hoje)}
      lanche={lanche ? { entregaId: lanche.entregaId, texto: lanche.texto } : null}
      turmas={config.turmas}
      token={gerarToken()}
      padrao={config.padraoProntuario}
    />
  );
}
