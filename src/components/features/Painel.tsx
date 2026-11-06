import { CalendarCheck, CalendarDays, Package, Sandwich } from "lucide-react";
import Link from "next/link";
import { Badge, EstadoVazio } from "@/components/ui/Basicos";
import { CabecalhoPagina } from "@/components/ui/CabecalhoPagina";
import { CabecalhoPainel } from "@/components/ui/GlassPanel";
import { NOMES_MES, formatarDiaMes, nomeDoDia } from "@/domain/datas";
import type { DadosPainel } from "@/server/consultas";
import { MarcarEntregue } from "./painel/MarcarEntregue";
import { MetricCard } from "./painel/MetricCard";
import { NumeroAnimado } from "./painel/NumeroAnimado";
import { GraficoPainel, SeletorVisao, VisaoProvider, type Visao } from "./painel/Visao";

export type { Visao };

const TOM = { PLANEJADA: "neutro", ENTREGUE: "sucesso", CANCELADA: "perigo" } as const;
const ROTULO = { PLANEJADA: "Planejada", ENTREGUE: "Entregue", CANCELADA: "Cancelada" } as const;

const LINK_PRIMARIO =
  "pressable focus-ring inline-flex h-10 items-center rounded-pill bg-accent-fill px-4 text-base font-medium text-white hover:bg-accent-fill-hover";

/**
 * Painel renderizado no servidor. Apenas as partes interativas (visao do grafico,
 * contagem dos numeros e o botao de entrega) sao componentes de cliente.
 */
export function Painel({
  dados,
  titulo,
  subtitulo,
  visaoInicial = "semana",
}: {
  dados: DadosPainel;
  titulo: string;
  subtitulo: string;
  visaoInicial?: Visao;
}) {
  const { entregaHoje, semana, tendencias } = dados;
  const mes = NOMES_MES[Number(dados.hoje.slice(5, 7)) - 1];

  return (
    <VisaoProvider inicial={visaoInicial}>
      <CabecalhoPagina
        titulo={titulo}
        subtitulo={subtitulo}
        acoes={
          <>
            <SeletorVisao />
            <Link href="/cardapio" className={LINK_PRIMARIO}>
              Planejar semana
            </Link>
          </>
        }
      />

      <section aria-label="Resumo" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          indice={0}
          titulo="Entrega de hoje"
          icone={<Sandwich size={16} strokeWidth={1.5} />}
          tendencia={tendencias.hoje}
          rodape={
            entregaHoje && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge tom={TOM[entregaHoje.status]}>{ROTULO[entregaHoje.status]}</Badge>
                {entregaHoje.status === "PLANEJADA" && <MarcarEntregue data={dados.hoje} />}
              </div>
            )
          }
        >
          {entregaHoje ? (
            <>
              <p className="truncate text-lg font-semibold">{entregaHoje.itemPrincipal?.nome}</p>
              <p className="truncate text-base text-secondary">{entregaHoje.bebida?.nome}</p>
            </>
          ) : (
            <p className="text-lg font-semibold">
              {dados.hojeLetivo
                ? "Sem entrega cadastrada"
                : dados.observacaoHoje
                  ? `Não letivo · ${dados.observacaoHoje}`
                  : "Não letivo"}
            </p>
          )}
        </MetricCard>

        <MetricCard
          indice={1}
          titulo="Entregas da semana"
          icone={<CalendarCheck size={16} strokeWidth={1.5} />}
          tendencia={tendencias.semana}
          rodape={
            <p className="text-sm text-secondary">
              {semana.planejadas} {semana.planejadas === 1 ? "planejada" : "planejadas"}
            </p>
          }
        >
          <p className="text-xl font-semibold">
            <NumeroAnimado valor={semana.entregues} atraso={0.04} />
            <span className="text-secondary">/{semana.letivos}</span>
          </p>
        </MetricCard>

        <MetricCard
          indice={2}
          titulo="Dias letivos restantes no mês"
          icone={<CalendarDays size={16} strokeWidth={1.5} />}
          tendencia={tendencias.mes}
          rodape={<p className="text-sm text-secondary">Em {mes}, a partir de hoje</p>}
        >
          <p className="text-xl font-semibold">
            <NumeroAnimado valor={dados.letivosRestantesMes} atraso={0.08} />
          </p>
        </MetricCard>

        <MetricCard
          indice={3}
          titulo="Itens ativos"
          icone={<Package size={16} strokeWidth={1.5} />}
          rodape={
            <p className="text-sm text-secondary">
              {tendencias.itens[0]} lanches · {tendencias.itens[1]} bebidas · {tendencias.itens[2]}{" "}
              biscoitos
            </p>
          }
        >
          <p className="text-xl font-semibold">
            <NumeroAnimado valor={dados.itensAtivos} atraso={0.12} />
          </p>
        </MetricCard>
      </section>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
        <section
          aria-labelledby="titulo-grafico"
          className="entrada surface-strong flex flex-col gap-6 rounded-panel p-6 lg:col-span-2"
          style={{ animationDelay: "160ms" }}
        >
          <GraficoPainel semana={dados.graficoSemana} mes={dados.graficoMes} nomeMes={mes} />
        </section>

        <section
          aria-labelledby="titulo-proximas"
          className="entrada surface-strong flex flex-col gap-4 rounded-panel p-6"
          style={{ animationDelay: "200ms" }}
        >
          <CabecalhoPainel id="titulo-proximas" titulo="Próximas entregas" />
          {dados.proximas.length === 0 ? (
            <EstadoVazio
              frase="Nenhuma entrega planejada."
              acao={
                <Link href="/cardapio?gerar=1" className={LINK_PRIMARIO}>
                  Gerar semana
                </Link>
              }
            />
          ) : (
            <ol className="flex flex-col">
              {dados.proximas.map((e) => {
                const hoje = e.data === dados.hoje && e.status === "PLANEJADA";
                return (
                  <li
                    key={e.id}
                    className="flex items-start gap-3 border-t border-white/6 py-3 first:border-t-0 first:pt-0"
                  >
                    <div className="w-12 shrink-0">
                      <p className="text-sm text-secondary capitalize">
                        {nomeDoDia(e.data).slice(0, 3)}
                      </p>
                      <p className="tabular text-base">{formatarDiaMes(e.data)}</p>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base">{e.itemPrincipal?.nome}</p>
                      <p className="truncate text-sm text-secondary">{e.bebida?.nome}</p>
                    </div>
                    {(e.data === dados.hoje || e.status !== "PLANEJADA") && (
                      <Badge tom={hoje ? "destaque" : TOM[e.status]}>
                        {hoje ? "Hoje" : ROTULO[e.status]}
                      </Badge>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </VisaoProvider>
  );
}
