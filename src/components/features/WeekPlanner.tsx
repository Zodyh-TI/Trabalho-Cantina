"use client";

import { useMovimento } from "@/lib/use-movimento";
import { ChevronLeft, ChevronRight, RefreshCw, X } from "lucide-react";
import { AnimatePresence, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Badge, EstadoVazio } from "@/components/ui/Basicos";
import { Button, IconButton } from "@/components/ui/Button";
import { CabecalhoPagina } from "@/components/ui/CabecalhoPagina";
import { Seletor } from "@/components/ui/Seletor";
import { useToast } from "@/components/ui/Toast";
import {
  formatarDiaMes,
  inicioDaSemana,
  nomeDoDia,
  rotuloSemana,
  somarDias,
  type DataISO,
} from "@/domain/datas";
import {
  GeracaoImpossivel,
  diasDaSemanaLetiva,
  ehLetivo,
  gerarSemana,
  opcoesDoCampo,
  tipoDoDia,
  validarSemana,
  type Calendario,
  type Campo,
  type EntregaPlano,
  type ItemCardapio,
  type OpcoesRegras,
  type Violacao,
} from "@/domain/menu-rules";
import { cn } from "@/lib/cn";
import { DUR_BASE, EASE_OUT } from "@/lib/motion";
import { alterarStatusAcao, salvarSemanaAcao } from "@/server/actions/negocio";
import {
  RegistrarEntrega,
  textoEntregue,
  type EntregaParaRegistro,
} from "./entrega/RegistrarEntrega";
import { AvisoSemEstoque } from "./estoque/AvisoSemEstoque";
import type { EntregaRegistrada, StatusEntrega } from "@/server/consultas";

interface Escolha {
  itemPrincipalId: string | null;
  bebidaId: string | null;
}

export interface WeekPlannerProps {
  segunda: DataISO;
  hoje: DataISO;
  itens: ItemCardapio[];
  calendario: Calendario;
  observacoes: Record<DataISO, string>;
  entregas: EntregaRegistrada[];
  opcoes: OpcoesRegras;
  gerarAoAbrir?: boolean;
  /** Entregas que podem ser registradas ou corrigidas (hoje; dias anteriores so admin). */
  registros?: Record<DataISO, EntregaParaRegistro>;
  /** Quantidade planejada padrao (Configuracao.alunosAtendidosPorDia). */
  alunosPorDia?: number;
  /** Controle Mes/Semana mostrado no cabecalho. */
  seletorVisao?: React.ReactNode;
}

const ROTULO_STATUS: Record<StatusEntrega, string> = {
  PLANEJADA: "Planejada",
  ENTREGUE: "Entregue",
  CANCELADA: "Cancelada",
};

const TOM_STATUS = { PLANEJADA: "neutro", ENTREGUE: "sucesso", CANCELADA: "perigo" } as const;

function escolhasIniciais(entregas: EntregaRegistrada[]): Record<DataISO, Escolha> {
  return Object.fromEntries(
    entregas.map((e) => [
      e.data,
      { itemPrincipalId: e.itemPrincipal?.id ?? null, bebidaId: e.bebida?.id ?? null },
    ]),
  );
}

/** Planejador semanal: 5 colunas, validacao ao vivo e "Gerar semana". */
export function WeekPlanner({
  segunda,
  hoje,
  itens,
  calendario,
  observacoes,
  entregas,
  opcoes,
  gerarAoAbrir = false,
  registros = {},
  alunosPorDia = 300,
  seletorVisao,
}: WeekPlannerProps) {
  const router = useRouter();
  const { avisar } = useToast();
  const [salvando, iniciarSalvar] = useTransition();
  const [escolhas, setEscolhas] = useState(() => escolhasIniciais(entregas));
  const porId = useMemo(() => new Map(itens.map((i) => [i.id, i])), [itens]);
  // Segunda a sexta, mais o sabado quando ele e dia de reposicao.
  const dias = diasDaSemanaLetiva(segunda, calendario);
  const diasLetivos = dias.filter((d) => ehLetivo(d, calendario));
  const salvas = useMemo(() => new Map(entregas.map((e) => [e.data, e])), [entregas]);

  const plano: EntregaPlano[] = diasLetivos.map((data) => ({
    data,
    itemPrincipal: porId.get(escolhas[data]?.itemPrincipalId ?? "") ?? null,
    bebida: porId.get(escolhas[data]?.bebidaId ?? "") ?? null,
  }));
  const violacoes = validarSemana(plano, calendario, opcoes);
  const iniciais = escolhasIniciais(entregas);
  const alterado = diasLetivos.some(
    (d) =>
      (escolhas[d]?.itemPrincipalId ?? null) !== (iniciais[d]?.itemPrincipalId ?? null) ||
      (escolhas[d]?.bebidaId ?? null) !== (iniciais[d]?.bebidaId ?? null),
  );
  const vazio = diasLetivos.every((d) => !escolhas[d]?.itemPrincipalId && !escolhas[d]?.bebidaId);

  const escolher = (data: DataISO, campo: Campo, id: string) => {
    setEscolhas((atual) => {
      const dia = atual[data] ?? { itemPrincipalId: null, bebidaId: null };
      return {
        ...atual,
        [data]: campo === "bebida" ? { ...dia, bebidaId: id } : { ...dia, itemPrincipalId: id },
      };
    });
  };

  const gerar = () => {
    // Dias ja entregues ficam como estao; o restante e sorteado ate a semana passar nas regras.
    const fixos = entregas.filter((e) => e.status === "ENTREGUE");
    try {
      for (let tentativa = 0; tentativa < 200; tentativa++) {
        const sugestao = gerarSemana(segunda, calendario, itens, undefined, opcoes).map(
          (e) => fixos.find((f) => f.data === e.data) ?? e,
        );
        if (validarSemana(sugestao, calendario, opcoes).length === 0) {
          setEscolhas(
            Object.fromEntries(
              sugestao.map((e) => [
                e.data,
                { itemPrincipalId: e.itemPrincipal!.id, bebidaId: e.bebida!.id },
              ]),
            ),
          );
          return;
        }
      }
      avisar("Não foi possível gerar uma semana com os dias já entregues.", "erro");
    } catch (erro) {
      avisar(erro instanceof GeracaoImpossivel ? erro.message : "Não foi possível gerar.", "erro");
    }
  };

  const gerouAoAbrir = useRef(false);
  useEffect(() => {
    if (gerarAoAbrir && !gerouAoAbrir.current && vazio) {
      gerouAoAbrir.current = true;
      gerar();
    }
    // Executa uma vez ao abrir com ?gerar=1.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const salvar = () =>
    iniciarSalvar(async () => {
      const resultado = await salvarSemanaAcao({
        segunda,
        dias: diasLetivos.map((data) => ({
          data,
          itemPrincipalId: escolhas[data]?.itemPrincipalId ?? null,
          bebidaId: escolhas[data]?.bebidaId ?? null,
        })),
      });
      if (resultado.ok) {
        avisar("Semana salva.", "sucesso");
        router.refresh();
      } else {
        avisar(resultado.erro, "erro");
      }
    });

  const bloqueioSalvar = violacoes.length > 0 || !alterado;

  return (
    <>
      <CabecalhoPagina
        titulo="Cardápio"
        subtitulo={rotuloSemana(segunda)}
        acoes={
          <>
            {seletorVisao}
            <nav aria-label="Semanas" className="flex items-center gap-1">
              <Link
                href={`/cardapio?semana=${somarDias(segunda, -7)}`}
                aria-label="Semana anterior"
                className="pressable focus-ring glass glass-interativo inline-flex size-10 items-center justify-center rounded-pill"
              >
                <ChevronLeft size={16} strokeWidth={1.5} />
              </Link>
              <Link
                href="/cardapio?visao=semana"
                aria-current={inicioDaSemana(hoje) === segunda ? "date" : undefined}
                className="pressable focus-ring glass glass-interativo inline-flex h-10 items-center rounded-pill px-4 text-base"
              >
                Hoje
              </Link>
              <Link
                href={`/cardapio?semana=${somarDias(segunda, 7)}`}
                aria-label="Próxima semana"
                className="pressable focus-ring glass glass-interativo inline-flex size-10 items-center justify-center rounded-pill"
              >
                <ChevronRight size={16} strokeWidth={1.5} />
              </Link>
            </nav>
            <Button
              icone={<RefreshCw size={16} strokeWidth={1.5} />}
              onClick={gerar}
              disabled={diasLetivos.length === 0}
            >
              Gerar semana
            </Button>
            <Button
              variante="primario"
              onClick={salvar}
              carregando={salvando}
              disabled={bloqueioSalvar}
              title={
                violacoes.length > 0
                  ? "Corrija os dias marcados antes de salvar."
                  : !alterado
                    ? "Nenhuma alteração para salvar."
                    : undefined
              }
            >
              Salvar
            </Button>
          </>
        }
      />

      {diasLetivos.length === 0 ? (
        <section className="surface-strong rounded-panel">
          <EstadoVazio frase="Esta semana não tem dias letivos." />
        </section>
      ) : (
        <>
          {vazio && (
            <section className="surface-strong mb-4 rounded-panel">
              <EstadoVazio
                frase="Nenhuma entrega planejada para esta semana."
                acao={
                  <Button variante="primario" onClick={gerar}>
                    Gerar semana
                  </Button>
                }
              />
            </section>
          )}
          <div
            className={cn(
              "grid grid-cols-1 gap-3 sm:grid-cols-2",
              dias.length > 5 ? "xl:grid-cols-6" : "xl:grid-cols-5",
            )}
          >
            {dias.map((data) => (
              <CelulaDia
                key={data}
                data={data}
                hoje={hoje}
                letivo={ehLetivo(data, calendario)}
                observacao={observacoes[data]}
                escolha={escolhas[data]}
                plano={plano}
                itens={itens}
                opcoes={opcoes}
                calendario={calendario}
                violacoes={violacoes.filter((v) => v.data === data)}
                salva={salvas.get(data)}
                registro={registros[data]}
                alunosPorDia={alunosPorDia}
                alterada={
                  (escolhas[data]?.itemPrincipalId ?? null) !==
                    (iniciais[data]?.itemPrincipalId ?? null) ||
                  (escolhas[data]?.bebidaId ?? null) !== (iniciais[data]?.bebidaId ?? null)
                }
                onEscolher={escolher}
              />
            ))}
          </div>
          <p className="mt-4 text-sm text-secondary" aria-live="polite">
            {violacoes.some((v) => !v.pendente)
              ? "Há regras não atendidas. Corrija os dias marcados para salvar."
              : violacoes.length > 0
                ? `Faltam ${violacoes.length} ${violacoes.length === 1 ? "escolha" : "escolhas"} para completar a semana.`
                : alterado
                  ? "Semana válida. Alterações ainda não salvas."
                  : "Semana salva."}
          </p>
        </>
      )}
    </>
  );
}

interface CelulaDiaProps {
  data: DataISO;
  hoje: DataISO;
  letivo: boolean;
  observacao?: string;
  escolha?: Escolha;
  plano: EntregaPlano[];
  itens: ItemCardapio[];
  opcoes: OpcoesRegras;
  calendario: Calendario;
  violacoes: Violacao[];
  salva?: EntregaRegistrada;
  registro?: EntregaParaRegistro;
  alunosPorDia: number;
  alterada: boolean;
  onEscolher: (data: DataISO, campo: Campo, id: string) => void;
}

function CelulaDia({
  data,
  hoje,
  letivo,
  observacao,
  escolha,
  plano,
  itens,
  opcoes,
  calendario,
  violacoes,
  salva,
  registro,
  alunosPorDia,
  alterada,
  onEscolher,
}: CelulaDiaProps) {
  const reduzido = useReducedMotion();
  const t = useMovimento();
  const tipo = tipoDoDia(data, calendario);
  const nome = nomeDoDia(data);
  const titulo = `${nome.charAt(0).toUpperCase()}${nome.slice(1)}`;
  const erros = violacoes.filter((v) => !v.pendente);
  const erroCampo = (campo: Campo) => erros.some((v) => v.campo === campo);
  const ehHoje = data === hoje;

  const opcoesSeletor = (campo: Campo) =>
    opcoesDoCampo(data, campo, plano, itens, opcoes, calendario).map((o) => ({
      valor: o.item.id,
      rotulo: o.item.nome,
      desabilitado: o.desabilitado,
      dica: o.motivo,
    }));

  // Item escolhido que ficou inativo continua visivel no botao.
  const comSelecionado = (lista: ReturnType<typeof opcoesSeletor>, id?: string | null) => {
    const item = id ? itens.find((i) => i.id === id) : undefined;
    return item && !lista.some((o) => o.valor === id)
      ? [...lista, { valor: item.id, rotulo: `${item.nome} (inativo)`, desabilitado: true }]
      : lista;
  };

  const trocaAnimada = (rotulo: string | null) => (
    <AnimatePresence mode="popLayout" initial={false}>
      <m.span
        key={rotulo ?? "vazio"}
        className="block truncate"
        initial={reduzido ? { opacity: 0 } : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduzido ? { opacity: 0 } : { opacity: 0, y: -10 }}
        transition={t({ duration: 0.18, ease: EASE_OUT })}
      >
        {rotulo ?? "Escolher"}
      </m.span>
    </AnimatePresence>
  );

  return (
    <m.section
      layout="position"
      aria-labelledby={`dia-${data}`}
      data-testid={`dia-${data}`}
      className={cn(
        "surface-strong flex min-h-[260px] flex-col gap-4 rounded-card p-4",
        erros.length > 0 && "border-danger/80!",
        !letivo && "opacity-80",
      )}
    >
      <header className="flex items-start justify-between gap-2">
        <div>
          <h2 id={`dia-${data}`} className="text-md">
            {titulo}{" "}
            <span className="tabular text-base font-medium text-secondary">
              {formatarDiaMes(data)}
            </span>
          </h2>
          <p className="text-sm text-secondary">
            {!letivo
              ? `Não letivo${observacao ? ` · ${observacao}` : ""}`
              : tipo === "LANCHE"
                ? "Lanche + bebida"
                : "Biscoito + bebida"}
          </p>
        </div>
        {ehHoje && <Badge tom="destaque">Hoje</Badge>}
      </header>

      {letivo ? (
        <>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-secondary">
              {tipo === "LANCHE" ? "Lanche" : "Biscoito"}
            </span>
            <Seletor
              rotulo={`${tipo === "LANCHE" ? "Lanche" : "Biscoito"} de ${nome}`}
              opcoes={comSelecionado(opcoesSeletor("itemPrincipal"), escolha?.itemPrincipalId)}
              valor={escolha?.itemPrincipalId ?? null}
              onChange={(id) => onEscolher(data, "itemPrincipal", id)}
              invalido={erroCampo("itemPrincipal")}
              renderValor={trocaAnimada}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-secondary">Bebida</span>
            <Seletor
              rotulo={`Bebida de ${nome}`}
              opcoes={comSelecionado(opcoesSeletor("bebida"), escolha?.bebidaId)}
              valor={escolha?.bebidaId ?? null}
              onChange={(id) => onEscolher(data, "bebida", id)}
              invalido={erroCampo("bebida")}
              renderValor={trocaAnimada}
            />
          </div>

          <AnimatePresence initial={false}>
            {erros.map((v) => (
              <m.p
                key={`${v.codigo}-${v.campo}-${v.mensagem}`}
                layout
                role="alert"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={t({ duration: DUR_BASE, ease: EASE_OUT })}
                className="text-sm text-danger-text"
              >
                {v.mensagem}
              </m.p>
            ))}
          </AnimatePresence>

          <RodapeStatus
            data={data}
            hoje={hoje}
            salva={salva}
            registro={registro}
            alunosPorDia={alunosPorDia}
            alterada={alterada}
          />
        </>
      ) : (
        <p className="mt-auto text-sm text-secondary">Sem entrega neste dia.</p>
      )}
    </m.section>
  );
}

function RodapeStatus({
  data,
  hoje,
  salva,
  registro,
  alunosPorDia,
  alterada,
}: {
  data: DataISO;
  hoje: DataISO;
  salva?: EntregaRegistrada;
  registro?: EntregaParaRegistro;
  alunosPorDia: number;
  alterada: boolean;
}) {
  const router = useRouter();
  const { avisar } = useToast();
  const [pendente, iniciar] = useTransition();
  const [semEstoque, setSemEstoque] = useState<string | null>(null);

  if (!salva || alterada) {
    return (
      <div className="mt-auto">
        <Badge>{salva ? "Alterada, não salva" : "Não salva"}</Badge>
      </div>
    );
  }

  const mudar = (status: StatusEntrega) =>
    iniciar(async () => {
      const r = await alterarStatusAcao({ data, status });
      if (r.ok) {
        avisar(
          status === "ENTREGUE"
            ? `Entrega de ${formatarDiaMes(data)} marcada como entregue.`
            : status === "CANCELADA"
              ? `Entrega de ${formatarDiaMes(data)} cancelada.`
              : `Entrega de ${formatarDiaMes(data)} voltou a planejada.`,
          "sucesso",
        );
        router.refresh();
      } else if ("faltaEstoque" in r && r.faltaEstoque) setSemEstoque(r.erro);
      else avisar(r.erro, "erro");
    });

  const diferenca = textoEntregue({
    quantidadePrincipal: salva.status === "ENTREGUE" ? salva.quantidadePrincipal : null,
    planejada: salva.quantidade ?? alunosPorDia,
  });
  // Hoje: "Registrar entrega" (quantidades reais) no lugar de "Marcar entregue".
  const registrarHoje = registro && data === hoje && salva.status === "PLANEJADA";
  const corrigir = registro && salva.status === "ENTREGUE";

  return (
    <div className="mt-auto flex flex-wrap items-center gap-2">
      <AvisoSemEstoque erro={semEstoque} onFechar={() => setSemEstoque(null)} />
      <Badge tom={TOM_STATUS[salva.status]}>{ROTULO_STATUS[salva.status]}</Badge>
      {diferenca && (
        <span
          className="tabular w-full text-xs text-warning-text"
          data-testid={`diferenca-${data}`}
        >
          {diferenca}
        </span>
      )}
      {(registrarHoje || corrigir) && <RegistrarEntrega entrega={registro} />}
      {salva.status === "PLANEJADA" && data <= hoje && !registrarHoje && (
        <Button tamanho="sm" onClick={() => mudar("ENTREGUE")} carregando={pendente}>
          Marcar entregue
        </Button>
      )}
      {salva.status === "PLANEJADA" && (
        <IconButton
          rotulo={`Cancelar entrega de ${formatarDiaMes(data)}`}
          tamanho="sm"
          onClick={() => mudar("CANCELADA")}
          disabled={pendente}
        >
          <X size={14} strokeWidth={1.5} />
        </IconButton>
      )}
      {salva.status !== "PLANEJADA" && (
        <Button
          tamanho="sm"
          variante="fantasma"
          onClick={() => mudar("PLANEJADA")}
          carregando={pendente}
        >
          Desfazer
        </Button>
      )}
    </div>
  );
}
