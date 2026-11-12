import { cookies } from "next/headers";
import { Painel } from "@/components/features/Painel";
import { COOKIE_CONSENTIMENTO, COOKIE_PREFERENCIAS, lerPreferencias } from "@/lib/cookies";
import { dataPorExtenso, hojeNaEscola, saudacao } from "@/domain/datas";
import { dadosPainel } from "@/server/consultas";
import { extrasPainel } from "@/server/painel-consultas";
import { exigirSessao } from "@/server/sessao-atual";

export const metadata = { title: "Painel" };

export default async function PaginaPainel({
  searchParams,
}: {
  searchParams: Promise<{ gastos?: string }>;
}) {
  const { usuario } = await exigirSessao();
  const hoje = hojeNaEscola();
  const { gastos } = await searchParams;
  const [dados, extras] = await Promise.all([
    dadosPainel(hoje),
    extrasPainel(hoje, gastos === "compras" ? "compras" : "consumo"),
  ]);
  const jar = await cookies();
  // Visao lembrada apenas com consentimento para cookies funcionais.
  const preferencias = lerPreferencias(
    jar.get(COOKIE_PREFERENCIAS)?.value ?? "",
    jar.get(COOKIE_CONSENTIMENTO)?.value ?? "",
  );
  const primeiroNome = usuario.nome.split(" ")[0];

  return (
    <Painel
      dados={dados}
      extras={extras}
      titulo={`${saudacao()}, ${primeiroNome}`}
      subtitulo={dataPorExtenso(hoje)}
      visaoInicial={preferencias.visao}
    />
  );
}
