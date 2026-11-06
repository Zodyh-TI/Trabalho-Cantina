"use client";

import { useMovimento } from "@/lib/use-movimento";
import { CalendarCheck, CalendarDays, Package, Sandwich } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge, EstadoVazio } from "@/components/ui/Basicos";
import { Button } from "@/components/ui/Button";
import { CabecalhoPagina } from "@/components/ui/CabecalhoPagina";
import { CabecalhoPainel } from "@/components/ui/GlassPanel";
import { Segmented } from "@/components/ui/Segmented";
import { useToast } from "@/components/ui/Toast";
import { formatarDiaMes, NOMES_MES, nomeDoDia } from "@/domain/datas";
import { gravarPreferencia } from "@/lib/cookies";
import { DUR_BASE, EASE_OUT } from "@/lib/motion";
import { alterarStatusAcao } from "@/server/actions/negocio";
import type { DadosPainel } from "@/server/consultas";
import { BarChart } from "./BarChart";
import { MetricCard, NumeroAnimado } from "./MetricCard";

export type Visao = "semana" | "mes";

const TOM = { PLANEJADA: "neutro", ENTREGUE: "sucesso", CANCELADA: "perigo" } as const;
const ROTULO = { PLANEJADA: "Planejada", ENTREGUE: "Entregue", CANCELADA: "Cancelada" } as const;

export function Painel({
  dados,
  titulo,
  subtitulo,
  visaoInicial = "semana",
  onVisao,
}: {
  dados: DadosPainel;
  titulo: string;
  subtitulo: string;
  visaoInicial?: Visao;
  onVisao?: (visao: Visao) => void;
}) {
  const router = useRouter();
  const t = useMovimento();
  const { avisar } = useToast();
  const [visao, setVisao] = useState<Visao>(visaoInicial);
  const [marcando, iniciar] = useTransition();
  const { entregaHoje, semana, tendencias } = dados;
  const mes = NOMES_MES[Number(dados.hoje.slice(5, 7)) - 1];

  const marcarEntregue = () =>
    iniciar(async () => {
      const r = await alterarStatusAcao({ data: dados.hoje, status: "ENTREGUE" });
      if (r.ok) {
        avisar("Entrega de hoje marcada como entregue.", "sucesso");
        router.refresh();
      } else avisar(r.erro, "erro");
    });

  const barras = (visao === "semana" ? dados.graficoSemana : dados.graficoMes).map((b) => ({
    chave: b.data,
    rotulo: visao === "semana" ? b.rotulo : `Sem. ${b.rotulo}`,
    rotuloCurto: visao === "semana" ? b.rotulo.split(" ")[0] : b.rotulo,
    valor: b.valor,
    maximo: b.maximo,
    legenda: b.legenda,
    atual: b.atual,
  }));

  return (
    <>
      <CabecalhoPagina
        titulo={titulo}
        subtitulo={subtitulo}
        acoes={
          <>
            <Segmented
              rotulo="Período do gráfico"
              valor={visao}
              onChange={(v) => {
                setVisao(v);
                gravarPreferencia({ visao: v });
                onVisao?.(v);
              }}
              opcoes={[
                { valor: "semana", rotulo: "Semana" },
                { valor: "mes", rotulo: "Mês" },
              ]}
            />
            <Link
              href="/cardapio"
              className="pressable focus-ring inline-flex h-10 items-center rounded-pill bg-accent-fill px-4 text-base font-medium text-white hover:bg-accent-fill-hover"
            >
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
                {entregaHoje.status === "PLANEJADA" && (
                  <Button
                    tamanho="sm"
                    variante="primario"
                    onClick={marcarEntregue}
                    carregando={marcando}
                  >
                    Marcar como entregue
                  </Button>
                )}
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
        <motion.section
          aria-labelledby="titulo-grafico"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={t({ duration: DUR_BASE, ease: EASE_OUT, delay: 0.16 })}
          className="surface-strong flex flex-col gap-6 rounded-panel p-6 lg:col-span-2"
        >
          <CabecalhoPainel
            id="titulo-grafico"
            titulo={visao === "semana" ? "Entregas da semana" : `Entregas de ${mes}`}
            legenda={
              visao === "semana"
                ? "Situação de cada dia. Hoje em destaque."
                : "Entregues por semana sobre os dias letivos."
            }
          />
          <BarChart
            key={visao}
            barras={barras}
            descricao={
              visao === "semana"
                ? "Situação das entregas de segunda a sexta"
                : `Entregas realizadas por semana em ${mes}`
            }
          />
        </motion.section>

        <motion.section
          aria-labelledby="titulo-proximas"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={t({ duration: DUR_BASE, ease: EASE_OUT, delay: 0.2 })}
          className="surface-strong flex flex-col gap-4 rounded-panel p-6"
        >
          <CabecalhoPainel id="titulo-proximas" titulo="Próximas entregas" />
          {dados.proximas.length === 0 ? (
            <EstadoVazio
              frase="Nenhuma entrega planejada."
              acao={
                <Link
                  href="/cardapio?gerar=1"
                  className="pressable focus-ring inline-flex h-10 items-center rounded-pill bg-accent-fill px-4 text-base font-medium text-white hover:bg-accent-fill-hover"
                >
                  Gerar semana
                </Link>
              }
            />
          ) : (
            <ol className="flex flex-col">
              {dados.proximas.map((e) => (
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
                    <Badge
                      tom={
                        e.data === dados.hoje && e.status === "PLANEJADA"
                          ? "destaque"
                          : TOM[e.status]
                      }
                    >
                      {e.data === dados.hoje && e.status === "PLANEJADA"
                        ? "Hoje"
                        : ROTULO[e.status]}
                    </Badge>
                  )}
                </li>
              ))}
            </ol>
          )}
        </motion.section>
      </div>
    </>
  );
}
