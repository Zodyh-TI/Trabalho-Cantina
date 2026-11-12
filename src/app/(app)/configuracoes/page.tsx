import { Configuracoes } from "@/components/features/Configuracoes";
import { BotaoPreferenciasCookies } from "@/components/features/CookieBanner";
import { carregarAnoLetivo, carregarConfiguracao, carregarOpcoesRegras } from "@/server/consultas";
import { env } from "@/lib/env";
import { exigirSessao } from "@/server/sessao-atual";

export const metadata = { title: "Configurações" };

export default async function PaginaConfiguracoes() {
  const { usuario } = await exigirSessao();
  const admin = usuario.papel === "ADMIN";
  const [regras, ano, config] = await Promise.all([
    carregarOpcoesRegras(),
    admin ? carregarAnoLetivo() : null,
    admin ? carregarConfiguracao() : null,
  ]);
  return (
    <Configuracoes
      usuario={usuario}
      regras={regras}
      anoLetivo={ano ? { inicio: ano.inicio, fim: ano.fim, metaDias: ano.metaDias } : null}
      gerais={config}
      linkAvaliacao={admin ? `${env().APP_ORIGIN ?? ""}/avaliacao` : null}
      preferenciasCookies={<BotaoPreferenciasCookies variante="botao" />}
    />
  );
}
