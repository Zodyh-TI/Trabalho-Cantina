import { Configuracoes } from "@/components/features/Configuracoes";
import { BotaoPreferenciasCookies } from "@/components/features/CookieBanner";
import { carregarOpcoesRegras } from "@/server/consultas";
import { exigirSessao } from "@/server/sessao-atual";

export const metadata = { title: "Configurações" };

export default async function PaginaConfiguracoes() {
  const { usuario } = await exigirSessao();
  const regras = await carregarOpcoesRegras();
  return (
    <Configuracoes
      usuario={usuario}
      regras={regras}
      preferenciasCookies={<BotaoPreferenciasCookies variante="botao" />}
    />
  );
}
