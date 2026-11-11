import { Fornecedores } from "@/components/features/Fornecedores";
import { dadosFornecedores } from "@/server/fornecedores-service";
import { exigirSessao } from "@/server/sessao-atual";

export const metadata = { title: "Fornecedores" };

export default async function PaginaFornecedores() {
  await exigirSessao();
  return <Fornecedores dados={await dadosFornecedores()} />;
}
