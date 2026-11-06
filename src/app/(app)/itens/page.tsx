import { ItensGrid } from "@/components/features/ItensGrid";
import { carregarItens } from "@/server/consultas";
import { exigirSessao } from "@/server/sessao-atual";

export const metadata = { title: "Itens" };

const FILTROS = ["TODOS", "LANCHE", "BEBIDA", "BISCOITO"] as const;

export default async function PaginaItens({
  searchParams,
}: {
  searchParams: Promise<{ categoria?: string }>;
}) {
  await exigirSessao();
  const { categoria } = await searchParams;
  const filtro = FILTROS.find((f) => f === categoria) ?? "TODOS";
  const itens = await carregarItens({ incluirInativos: true });
  return <ItensGrid itens={itens} filtroInicial={filtro} />;
}
