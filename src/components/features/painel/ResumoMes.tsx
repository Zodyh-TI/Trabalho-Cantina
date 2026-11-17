import { CabecalhoPainel } from "@/components/ui/GlassPanel";
import type { ResumoMes as Resumo } from "@/domain/resumo-mes";
import { cn } from "@/lib/cn";
import { NumeroAnimado, type FormatoNumero } from "./NumeroAnimado";

const NOME_CATEGORIA = { LANCHE: "Lanche", BEBIDA: "Bebida", BISCOITO: "Biscoito" } as const;
const PERCENTUAL = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const INTEIRO = new Intl.NumberFormat("pt-BR");

/** "+4,2% sobre outubro" / "−3 sobre outubro" / "igual a outubro" / "sem base em outubro". */
function textoVariacao(v: number | null, tipo: "percentual" | "absoluta", mesAnterior: string) {
  if (v === null) return `sem base em ${mesAnterior}`;
  if (v === 0) return `igual a ${mesAnterior}`;
  const sinal = v > 0 ? "+" : "−";
  const numero =
    tipo === "percentual" ? `${PERCENTUAL.format(Math.abs(v))}%` : INTEIRO.format(Math.abs(v));
  return `${sinal}${numero} sobre ${mesAnterior}`;
}

function Linha({
  rotulo,
  valor,
  formato = "inteiro",
  complemento,
  variacao,
  indice,
  testId,
}: {
  rotulo: string;
  valor: number | null;
  formato?: FormatoNumero;
  complemento?: React.ReactNode;
  variacao: string;
  indice: number;
  testId?: string;
}) {
  return (
    <div
      className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-t border-tinta/6 py-2.5 first:border-t-0 first:pt-0"
      data-testid={testId}
    >
      <dt className="text-base text-secondary">{rotulo}</dt>
      <dd className="flex flex-col items-end">
        <span className="tabular text-base font-medium text-primary">
          {valor === null ? (
            "–"
          ) : (
            <NumeroAnimado valor={valor} formato={formato} atraso={0.04 * indice} />
          )}
          {complemento}
        </span>
        <span className="tabular text-xs text-secondary">{variacao}</span>
      </dd>
    </div>
  );
}

/**
 * Resumo do mes no Painel, sem grafico: gasto do mes ate hoje, gasto por categoria,
 * custo medio por aluno por dia letivo, entregas feitas e planejadas e a diferenca entre
 * o entregue e o planejado. Cada numero traz a variacao sobre o mesmo periodo do mes
 * anterior.
 */
export function ResumoMes({
  resumo,
  nomeMes,
  mesAnterior,
}: {
  resumo: Resumo;
  nomeMes: string;
  mesAnterior: string;
}) {
  return (
    <>
      <CabecalhoPainel
        id="titulo-resumo"
        titulo="Resumo do mês"
        legenda={`${nomeMes.charAt(0).toUpperCase()}${nomeMes.slice(1)} até hoje, comparado ao mesmo período de ${mesAnterior}.`}
      />
      <dl className="flex flex-col">
        <Linha
          indice={0}
          rotulo="Gasto do mês até hoje"
          valor={resumo.gasto}
          formato="reais"
          variacao={textoVariacao(resumo.variacaoGasto, "percentual", mesAnterior)}
          testId="gasto-mes"
        />
        {resumo.categorias.map((c, i) => (
          <Linha
            key={c.categoria}
            indice={i + 1}
            rotulo={NOME_CATEGORIA[c.categoria]}
            valor={c.valor}
            formato="reais"
            complemento={<span className="text-secondary"> · {c.percentual}%</span>}
            variacao={textoVariacao(c.variacao, "percentual", mesAnterior)}
            testId={`gasto-${c.categoria.toLowerCase()}`}
          />
        ))}
        <Linha
          indice={4}
          rotulo="Custo médio por aluno por dia letivo"
          valor={resumo.custoPorAluno}
          formato="reais"
          variacao={textoVariacao(resumo.variacaoCustoPorAluno, "percentual", mesAnterior)}
          testId="custo-aluno"
        />
        <Linha
          indice={5}
          rotulo="Entregas realizadas"
          valor={resumo.entregues}
          complemento={
            <span className="text-secondary"> de {INTEIRO.format(resumo.planejadas)} entregas</span>
          }
          variacao={textoVariacao(resumo.variacaoEntregues, "absoluta", mesAnterior)}
          testId="entregas-mes"
        />
        <Linha
          indice={6}
          rotulo="Entregue menos planejado"
          valor={resumo.diferenca}
          formato="sinal"
          complemento={<span className="text-secondary"> unidades</span>}
          variacao={textoVariacao(resumo.variacaoDiferenca, "absoluta", mesAnterior)}
          testId="diferenca-mes"
        />
      </dl>
      <p className={cn("text-xs text-secondary")}>
        Gasto pelo custo dos lotes baixados nas entregas, já descontados os estornos.
      </p>
    </>
  );
}
