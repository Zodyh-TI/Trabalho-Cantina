import { cookies } from "next/headers";
import { AvaliacaoForm } from "@/components/features/AvaliacaoForm";
import { dataPorExtenso, hojeNaEscola } from "@/domain/datas";
import { COOKIE_AVALIACAO, gerarToken, lancheParaAvaliar } from "@/server/avaliacao-service";
import { carregarConfiguracao } from "@/server/consultas";

export const metadata = { title: "Avalie o lanche" };

/** Avaliacao anonima do lanche, aberta por QR code no refeitorio. Sem login. */
export default async function PaginaAvaliacao() {
  const hoje = hojeNaEscola();
  const [lanche, config, jar] = await Promise.all([
    lancheParaAvaliar(hoje),
    carregarConfiguracao(),
    cookies(),
  ]);
  return (
    <AvaliacaoForm
      data={dataPorExtenso(hoje)}
      lanche={lanche ? { entregaId: lanche.entregaId, texto: lanche.texto } : null}
      jaAvaliou={!!lanche && jar.get(COOKIE_AVALIACAO)?.value === lanche.entregaId}
      turmas={config.turmas}
      token={gerarToken()}
    />
  );
}
