import { Estoque } from "@/components/features/estoque/Estoque";
import { ehDataISO, hojeNaEscola, somarDias } from "@/domain/datas";
import type { Categoria } from "@/domain/menu-rules";
import { db } from "@/lib/db";
import {
  movimentacoesRecentes,
  recebimentosEFornecedores,
  serieGrafico,
  situacaoEstoque,
  ultimosCustos,
} from "@/server/estoque-consultas";
import { dadosRegistroEntrega } from "@/server/entrega-service";
import { exigirSessao } from "@/server/sessao-atual";

export const metadata = { title: "Estoque" };

const CATEGORIAS: Categoria[] = ["LANCHE", "BEBIDA", "BISCOITO"];
type Periodo = "30" | "90" | "ano" | "personalizado";

/**
 * Estoque: alertas, grafico com filtros na URL (?modo=produto&itens=...&de=...&ate=...),
 * saldo por produto, lotes, movimentacoes e recebimentos.
 */
export default async function PaginaEstoque({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { usuario } = await exigirSessao();
  const p = await searchParams;
  const hoje = hojeNaEscola();
  const situacao = await situacaoEstoque(hoje);

  const modo = p.modo === "categoria" ? "categoria" : "produto";
  const ids = new Set(situacao.linhas.map((l) => l.id));
  const pedidos = (p.itens ?? "").split(",").filter((i) => ids.has(i));
  // Padrao: os 5 produtos com menor cobertura.
  const itens = pedidos.length
    ? pedidos
    : situacao.linhas
        .filter((l) => l.controlado)
        .slice(0, 5)
        .map((l) => l.id);
  const categorias = (p.categorias ?? "")
    .split(",")
    .filter((c): c is Categoria => (CATEGORIAS as string[]).includes(c));
  const periodo: Periodo =
    (["30", "90", "ano", "personalizado"] as const).find((x) => x === p.periodo) ?? "90";
  let de = p.de && ehDataISO(p.de) ? p.de : somarDias(hoje, -45);
  let ate = p.ate && ehDataISO(p.ate) ? p.ate : somarDias(hoje, 45);
  if (de > ate) [de, ate] = [ate, de];
  // Limite do periodo: dois anos (o grafico agrega por dia).
  if (ate > somarDias(de, 730)) ate = somarDias(de, 730);
  const filtro = {
    modo,
    itens,
    categorias: categorias.length ? categorias : CATEGORIAS,
    periodo,
    de,
    ate,
  } as const;

  const [grafico, movimentacoes, extras, custos, produtos, registro] = await Promise.all([
    serieGrafico(filtro, situacao.linhas, hoje),
    movimentacoesRecentes(),
    recebimentosEFornecedores(),
    ultimosCustos(),
    db.item.findMany({
      where: { ativo: true },
      select: { id: true, nome: true, categoria: true, custoReferenciaCentavos: true },
      orderBy: { nome: "asc" },
    }),
    dadosRegistroEntrega([hoje]),
  ]);

  return (
    <Estoque
      hoje={hoje}
      entregaHoje={registro[hoje] ?? null}
      abrirRecebimento={p.receber === "1"}
      abaInicial={
        (["saldo", "lotes", "movimentacoes", "recebimentos"] as const).find((a) => a === p.aba) ??
        "saldo"
      }
      admin={usuario.papel === "ADMIN"}
      ano={situacao.ano}
      config={situacao.config}
      linhas={situacao.linhas}
      lotes={situacao.lotes}
      alertas={situacao.alertas}
      movimentacoes={movimentacoes}
      recebimentos={extras.recebimentos}
      fornecedores={extras.fornecedores}
      produtos={produtos}
      ultimosCustos={custos}
      filtro={{ ...filtro, itens: [...filtro.itens], categorias: [...filtro.categorias] }}
      grafico={{ datas: grafico.datas, series: grafico.series, recebimentos: grafico.recebimentos }}
    />
  );
}
