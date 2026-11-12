import { cookies } from "next/headers";
import { ItensGrid } from "@/components/features/ItensGrid";
import { avisoCatalogo } from "@/domain/menu-rules";
import { COOKIE_CONSENTIMENTO, COOKIE_PREFERENCIAS, lerPreferencias } from "@/lib/cookies";
import { carregarItens } from "@/server/consultas";
import { exigirSessao } from "@/server/sessao-atual";

export const metadata = { title: "Itens" };

const FILTROS = ["TODOS", "LANCHE", "BEBIDA", "BISCOITO"] as const;

export default async function PaginaItens({
  searchParams,
}: {
  searchParams: Promise<{ categoria?: string }>;
}) {
  const { usuario } = await exigirSessao();
  const { categoria } = await searchParams;
  const jar = await cookies();
  const { ultimaAba } = lerPreferencias(
    jar.get(COOKIE_PREFERENCIAS)?.value ?? "",
    jar.get(COOKIE_CONSENTIMENTO)?.value ?? "",
  );
  const filtro = FILTROS.find((f) => f === (categoria ?? ultimaAba)) ?? "TODOS";
  const itens = await carregarItens({ incluirInativos: true });
  return (
    <ItensGrid
      itens={itens}
      filtroInicial={filtro}
      podeEditar={usuario.papel === "ADMIN"}
      aviso={avisoCatalogo(itens)}
    />
  );
}
