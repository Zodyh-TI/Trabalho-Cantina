import { AlertTriangle, CalendarDays, History, Sandwich } from "lucide-react";
import Link from "next/link";
import { Badge, EstadoVazio } from "@/components/ui/Basicos";
import { CabecalhoPagina } from "@/components/ui/CabecalhoPagina";
import { CabecalhoPainel } from "@/components/ui/GlassPanel";
import { NOMES_MES, formatarDiaMes, inicioDaSemana, nomeDoDia } from "@/domain/datas";
import { textoDiasLetivos, textoFaltaMeta } from "@/domain/dias-letivos";
import { formatarNumero } from "@/domain/estoque";
import type { DadosPainel, EntregaRegistrada } from "@/server/consultas";
import type { DestaqueEstoque, extrasPainel, semanaDoPainel } from "@/server/painel-consultas";
import { ResumoMes } from "./painel/ResumoMes";
import { EstoqueDestaque, SemanaLinha } from "./painel/Destaques";
import { MarcarEntregue } from "./painel/MarcarEntregue";
import { MetricCard } from "./painel/MetricCard";
import { NumeroAnimado } from "./painel/NumeroAnimado";
import { NaVisao, SeletorVisao, VisaoProvider, type Visao } from "./painel/Visao";

export type { Visao };

type Extras = Awaited<ReturnType<typeof extrasPainel>>;

const TOM = { PLANEJADA: "neutro", ENTREGUE: "sucesso", CANCELADA: "perigo" } as const;
const ROTULO = { PLANEJADA: "Planejada", ENTREGUE: "Entregue", CANCELADA: "Cancelada" } as const;

const LINK_PRIMARIO =
  "pressable focus-ring inline-flex h-10 items-center rounded-pill bg-accent-fill px-4 text-base font-medium text-white hover:bg-accent-fill-hover";
const LINK_PEQUENO =
  "pressable focus-ring glass glass-interativo inline-flex h-8 items-center rounded-pill px-3 text-sm font-medium text-primary";

/**
 * Painel renderizado no servidor. Apenas as partes interativas (visao das proximas
 * entregas, gastos, contagem dos numeros e o botao de entrega) sao componentes de cliente.
 */
export function Painel({
  dados,
  extras,
  titulo,
  subtitulo,
  visaoInicial = "semana",
  semana,
  destaque,
}: {
  dados: DadosPainel;
  extras: Extras;
  titulo: string;
  subtitulo: string;
  visaoInicial?: Visao;
  semana: Awaited<ReturnType<typeof semanaDoPainel>>;
  destaque: DestaqueEstoque[];
}) {
  const { entregaHoje, tendencias } = dados;
  const { ultimaEntrega, ano, alertas, resumoMes } = extras;
  const mesAtual = Number(dados.hoje.slice(5, 7));

  return (
    <VisaoProvider inicial={visaoInicial}>
      <CabecalhoPagina
        titulo={titulo}
        subtitulo={subtitulo}
        acoes={
          <>
            <SeletorVisao />
            <Link href="/cardapio?visao=mes" className={LINK_PRIMARIO}>
              Planejar cardápio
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
          titulo="Última entrega"
          icone={<History size={16} strokeWidth={1.5} />}
          rodape={
            ultimaEntrega?.entrega ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge tom={TOM[ultimaEntrega.entrega.status]}>
                  {ROTULO[ultimaEntrega.entrega.status]}
                </Badge>
                <span className="tabular text-sm text-secondary">
                  {formatarNumero(ultimaEntrega.entrega.quantidade)} alunos
                </span>
              </div>
            ) : ultimaEntrega ? (
              <Link
                href={`/cardapio?visao=semana&semana=${inicioDaSemana(ultimaEntrega.data)}`}
                className={LINK_PEQUENO}
              >
                Registrar
              </Link>
            ) : null
          }
        >
          {ultimaEntrega?.entrega ? (
            <div data-testid="ultima-entrega">
              <p className="text-sm text-secondary capitalize">
                {nomeDoDia(ultimaEntrega.data)}, {formatarDiaMes(ultimaEntrega.data)}
              </p>
              <p className="truncate text-lg font-semibold">{ultimaEntrega.entrega.principal}</p>
              <p className="truncate text-base text-secondary">{ultimaEntrega.entrega.bebida}</p>
            </div>
          ) : (
            <p className="text-base font-semibold" data-testid="ultima-entrega">
              {ultimaEntrega
                ? `Sem registro de entrega em ${formatarDiaMes(ultimaEntrega.data)}`
                : "Nenhum dia letivo recente"}
            </p>
          )}
        </MetricCard>

        <MetricCard
          indice={2}
          titulo="Dias letivos"
          icone={<CalendarDays size={16} strokeWidth={1.5} />}
          rodape={
            ano ? (
              <p className="tabular text-sm text-secondary" data-testid="falta-meta">
                {textoFaltaMeta(ano.resumo.planejados, ano.resumo.meta) ??
                  `${ano.resumo.cumpridos} cumpridos · ${ano.resumo.restantes} restantes`}
              </p>
            ) : (
              <Link href="/configuracoes" className={LINK_PEQUENO}>
                Definir ano letivo
              </Link>
            )
          }
        >
          {ano ? (
            <p
              className="text-xl font-semibold"
              data-testid="dias-letivos"
              aria-label={textoDiasLetivos(ano.resumo.planejados, ano.resumo.meta)}
            >
              <NumeroAnimado valor={ano.resumo.planejados} atraso={0.08} />
              <span className="text-base text-secondary"> de {ano.resumo.meta} dias letivos</span>
            </p>
          ) : (
            <p className="text-base text-secondary">Sem ano letivo</p>
          )}
        </MetricCard>

        <MetricCard
          indice={3}
          titulo="Alertas de estoque"
          icone={<AlertTriangle size={16} strokeWidth={1.5} />}
          rodape={
            <Link href="/estoque" className={LINK_PEQUENO}>
              Abrir estoque
            </Link>
          }
        >
          <p className="text-xl font-semibold">
            <NumeroAnimado valor={alertas.total} atraso={0.12} />
          </p>
          <p className="text-sm text-secondary">
            {alertas.reposicao} de reposição · {alertas.validade} de validade
          </p>
        </MetricCard>
      </section>

      <SemanaLinha dias={semana} hoje={dados.hoje} />

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
        <section
          aria-labelledby="titulo-resumo"
          className="entrada surface-strong flex flex-col gap-4 rounded-panel p-6 lg:col-span-2"
          style={{ animationDelay: "160ms" }}
        >
          <ResumoMes
            resumo={resumoMes}
            nomeMes={NOMES_MES[mesAtual - 1]}
            mesAnterior={NOMES_MES[(mesAtual + 10) % 12]}
          />
        </section>

        <div className="flex flex-col gap-3">
          <EstoqueDestaque itens={destaque} hoje={dados.hoje} />
          <section
            aria-labelledby="titulo-proximas"
            className="entrada surface-strong flex flex-col gap-4 rounded-panel p-6"
            style={{ animationDelay: "200ms" }}
          >
            <CabecalhoPainel id="titulo-proximas" titulo="Próximas entregas" />
            <NaVisao visao="semana">
              <ListaProximas entregas={extras.proximasSemana} hoje={dados.hoje} />
            </NaVisao>
            <NaVisao visao="mes">
              <ListaProximas entregas={extras.proximasMes} hoje={dados.hoje} />
            </NaVisao>
            {alertas.total > 0 && (
              <Link
                href="/estoque"
                className="focus-ring rounded-card border border-warning-text/40 bg-warning-text/10 px-3 py-2 text-sm text-warning-text"
              >
                {alertas.total} {alertas.total === 1 ? "alerta" : "alertas"} de estoque. Ver no
                Estoque.
              </Link>
            )}
          </section>
        </div>
      </div>
    </VisaoProvider>
  );
}

function ListaProximas({ entregas, hoje }: { entregas: EntregaRegistrada[]; hoje: string }) {
  if (entregas.length === 0) {
    return (
      <EstadoVazio
        frase="Nenhuma entrega planejada."
        acao={
          <Link href="/cardapio?visao=semana&gerar=1" className={LINK_PRIMARIO}>
            Gerar semana
          </Link>
        }
      />
    );
  }
  return (
    <ol className="flex flex-col">
      {entregas.map((e) => {
        const ehHoje = e.data === hoje && e.status === "PLANEJADA";
        return (
          <li
            key={e.id}
            className="flex items-start gap-3 border-t border-tinta/6 py-3 first:border-t-0 first:pt-0"
          >
            <div className="w-12 shrink-0">
              <p className="text-sm text-secondary capitalize">{nomeDoDia(e.data).slice(0, 3)}</p>
              <p className="tabular text-base">{formatarDiaMes(e.data)}</p>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base">{e.itemPrincipal?.nome}</p>
              <p className="truncate text-sm text-secondary">{e.bebida?.nome}</p>
            </div>
            {(e.data === hoje || e.status !== "PLANEJADA") && (
              <Badge tom={ehHoje ? "destaque" : TOM[e.status]}>
                {ehHoje ? "Hoje" : ROTULO[e.status]}
              </Badge>
            )}
          </li>
        );
      })}
    </ol>
  );
}
