import { Check, Clock } from "lucide-react";
import Link from "next/link";
import { CabecalhoPainel } from "@/components/ui/GlassPanel";
import { formatarDiaMes, nomeDoDia, somarDias, type DataISO } from "@/domain/datas";
import { formatarNumero } from "@/domain/estoque";
import type { EntregaRegistrada } from "@/server/consultas";
import type { DestaqueEstoque } from "@/server/painel-consultas";

interface DiaSemana {
  data: DataISO;
  letivo: boolean;
  entrega: EntregaRegistrada | null;
}

/**
 * "Sua semana": linha do tempo dos dias letivos da semana com o estado de cada entrega e
 * o progresso (entregues / dias letivos). So CSS: barra cresce da esquerda, sem glow.
 */
export function SemanaLinha({ dias, hoje }: { dias: DiaSemana[]; hoje: DataISO }) {
  const letivos = dias.filter((d) => d.letivo);
  const entregues = letivos.filter((d) => d.entrega?.status === "ENTREGUE").length;
  const progresso = letivos.length > 0 ? entregues / letivos.length : 0;
  const semCardapio = letivos.filter((d) => !d.entrega && d.data >= hoje).length;

  return (
    <section
      aria-labelledby="titulo-semana"
      className="entrada surface-strong mt-3 flex flex-col gap-5 rounded-panel p-6"
      style={{ animationDelay: "120ms" }}
    >
      <CabecalhoPainel
        id="titulo-semana"
        titulo="Sua semana"
        legenda={
          letivos.length > 0
            ? `${entregues} de ${letivos.length} entregas feitas`
            : "Sem dias letivos nesta semana"
        }
        acao={
          semCardapio > 0 ? (
            <Link
              href="/cardapio?visao=semana&gerar=1"
              className="pressable focus-ring inline-flex h-8 items-center rounded-pill bg-accent-fill px-3 text-sm font-medium text-white hover:bg-accent-fill-hover"
            >
              Planejar {semCardapio} {semCardapio === 1 ? "dia" : "dias"}
            </Link>
          ) : undefined
        }
      />

      <div
        className="h-1.5 overflow-hidden rounded-pill bg-tinta/8"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={letivos.length}
        aria-valuenow={entregues}
        aria-label="Entregas da semana"
      >
        <div
          className="barra-destaque h-full rounded-pill bg-accent"
          style={{ width: `${Math.round(progresso * 100)}%` }}
        />
      </div>

      <ol
        className={`grid grid-cols-2 gap-2 sm:grid-cols-3 ${dias.length > 5 ? "lg:grid-cols-6" : "lg:grid-cols-5"}`}
      >
        {dias.map((d, i) => (
          <DiaCartao key={d.data} dia={d} hoje={hoje} indice={i} />
        ))}
      </ol>
    </section>
  );
}

function DiaCartao({ dia, hoje, indice }: { dia: DiaSemana; hoje: DataISO; indice: number }) {
  const ehHoje = dia.data === hoje;
  const entregue = dia.entrega?.status === "ENTREGUE";
  const cancelada = dia.entrega?.status === "CANCELADA";
  const passado = dia.data < hoje;

  const estado = !dia.letivo
    ? "Não letivo"
    : entregue
      ? "Entregue"
      : cancelada
        ? "Cancelada"
        : dia.entrega
          ? ehHoje
            ? "Hoje"
            : "Planejada"
          : passado
            ? "Sem registro"
            : "Sem cardápio";

  return (
    <li
      className={[
        "entrada flex min-h-28 flex-col gap-2 rounded-card border p-3 transition-colors duration-150",
        ehHoje ? "border-accent/60 bg-accent/10" : "border-tinta/8 bg-tinta/3 hover:bg-tinta/6",
        !dia.letivo ? "opacity-60" : "",
      ].join(" ")}
      style={{ animationDelay: `${160 + indice * 40}ms` }}
      aria-current={ehHoje ? "date" : undefined}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium capitalize">{nomeDoDia(dia.data).slice(0, 3)}</p>
          <p className="tabular text-sm text-secondary">{formatarDiaMes(dia.data)}</p>
        </div>
        <span
          className={[
            "grid size-6 place-items-center rounded-full",
            entregue
              ? "bg-success text-white"
              : ehHoje
                ? "bg-accent text-white"
                : "border border-tinta/15 text-secondary",
          ].join(" ")}
          aria-hidden
        >
          {entregue ? <Check size={14} strokeWidth={2} /> : <Clock size={12} strokeWidth={1.5} />}
        </span>
      </div>
      {dia.entrega ? (
        <div className="min-w-0">
          <p className="truncate text-sm">{dia.entrega.itemPrincipal?.nome}</p>
          <p className="truncate text-sm text-secondary">{dia.entrega.bebida?.nome}</p>
        </div>
      ) : (
        <p className="text-sm text-secondary">{estado}</p>
      )}
      {dia.entrega && (
        <p
          className={[
            "mt-auto text-xs font-medium",
            entregue ? "text-success-text" : ehHoje ? "text-accent-text" : "text-secondary",
          ].join(" ")}
        >
          {estado}
        </p>
      )}
    </li>
  );
}

const ROTULO_CATEGORIA = { LANCHE: "Lanche", BEBIDA: "Bebida", BISCOITO: "Biscoito" } as const;

/** "Estoque em destaque": saldo dos itens com barras proporcionais e aviso de validade. */
export function EstoqueDestaque({
  itens,
  hoje,
  diasAviso = 30,
}: {
  itens: DestaqueEstoque[];
  hoje: DataISO;
  diasAviso?: number;
}) {
  const maior = Math.max(1, ...itens.map((i) => i.saldo));
  const limiteAviso = somarDias(hoje, diasAviso);

  return (
    <section
      aria-labelledby="titulo-destaque-estoque"
      className="entrada surface-strong flex flex-col gap-4 rounded-panel p-6"
      style={{ animationDelay: "240ms" }}
    >
      <CabecalhoPainel
        id="titulo-destaque-estoque"
        titulo="Estoque em destaque"
        legenda="Validade próxima primeiro, depois o maior saldo"
        acao={
          <Link
            href="/estoque"
            className="pressable focus-ring glass glass-interativo inline-flex h-8 shrink-0 items-center rounded-pill px-3 text-sm font-medium whitespace-nowrap text-primary"
          >
            Ver estoque
          </Link>
        }
      />
      {itens.length === 0 ? (
        <p className="py-6 text-center text-base text-secondary">Nenhum item com saldo.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {itens.map((item, i) => {
            const vencido = item.validade !== null && item.validade < hoje;
            const vencendo = !vencido && item.validade !== null && item.validade <= limiteAviso;
            return (
              <li key={item.itemId} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 truncate text-sm">
                    {item.nome}
                    <span className="text-secondary"> · {ROTULO_CATEGORIA[item.categoria]}</span>
                  </p>
                  <p className="tabular shrink-0 text-sm font-medium">
                    {formatarNumero(item.saldo)}
                  </p>
                </div>
                <div className="h-1.5 overflow-hidden rounded-pill bg-tinta/8">
                  <div
                    className={[
                      "barra-destaque h-full rounded-pill",
                      vencido ? "bg-danger" : vencendo ? "bg-warning-text" : "bg-accent",
                    ].join(" ")}
                    style={{
                      width: `${Math.max(3, Math.round((item.saldo / maior) * 100))}%`,
                      animationDelay: `${280 + i * 30}ms`,
                    }}
                  />
                </div>
                {item.validade && (vencido || vencendo) && (
                  <p className={vencido ? "text-xs text-danger-text" : "text-xs text-warning-text"}>
                    {vencido ? "Vencido em " : "Vence em "}
                    {formatarDiaMes(item.validade)}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
