"use client";

import { CalendarPlus, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { CabecalhoPagina } from "@/components/ui/CabecalhoPagina";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Segmented } from "@/components/ui/Segmented";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { dentroDoAno, type ResumoAnoLetivo } from "@/domain/ano-letivo";
import { textoDiasLetivos, textoFaltaMeta } from "@/domain/dias-letivos";
import {
  NOMES_MES,
  diaDaSemana,
  diasDoMes,
  ehDataISO,
  ehFimDeSemana,
  formatarData,
  formatarDiaMes,
  nomeDoDia,
  type DataISO,
} from "@/domain/datas";
import { NumeroAnimado } from "@/components/features/painel/NumeroAnimado";
import { cn } from "@/lib/cn";
import { useAoAbrir } from "@/lib/use-ao-abrir";
import {
  definirDiaAcao,
  definirReposicaoAcao,
  previaDiaAcao,
  registrarFeriadoNaoPrevistoAcao,
} from "@/server/actions/negocio";

type TipoDia = "LETIVO" | "FERIADO" | "NAO_PREVISTO" | "RECESSO" | "REPOSICAO";

interface Registro {
  data: DataISO;
  letivo: boolean;
  tipo: TipoDia;
  observacao: string | null;
  tipoEntregaReposicao: "LANCHE" | "BISCOITO" | null;
}

interface EntregaResumo {
  data: DataISO;
  status: "PLANEJADA" | "ENTREGUE" | "CANCELADA";
  resumo: string;
}

const CABECALHO = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
const SUGESTOES = ["Feriado", "Conselho de classe", "Recesso", "Reunião pedagógica"];

const ROTULO_TIPO: Record<TipoDia, string> = {
  LETIVO: "Letivo",
  FERIADO: "Feriado",
  NAO_PREVISTO: "Feriado não previsto",
  RECESSO: "Recesso",
  REPOSICAO: "Reposição",
};

/** Cor de cada tipo de dia (borda + fundo), com legenda. */
const ESTILO_TIPO: Record<Exclude<TipoDia, "LETIVO">, string> = {
  FERIADO: "border-dashed border-tinta/25 bg-transparent text-secondary hover:bg-tinta/6",
  NAO_PREVISTO: "border-warning-text/45 bg-warning-text/10 text-secondary hover:bg-warning-text/16",
  RECESSO: "border-transparent bg-tinta/10 text-secondary hover:bg-tinta/14",
  REPOSICAO: "border-accent/50 bg-accent/12 hover:bg-accent/18",
};

const MOTIVOS = [
  { valor: "FERIADO_MUNICIPAL", rotulo: "Feriado municipal" },
  { valor: "PONTO_FACULTATIVO", rotulo: "Ponto facultativo" },
  { valor: "SUSPENSAO_AULAS", rotulo: "Suspensão de aulas" },
  { valor: "OUTRO", rotulo: "Outro" },
] as const;
type Motivo = (typeof MOTIVOS)[number]["valor"];

function mesVizinho(ano: number, mes: number, delta: number): string {
  const d = new Date(Date.UTC(ano, mes - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

const linkVidro =
  "pressable focus-ring glass glass-interativo inline-flex size-10 items-center justify-center rounded-pill";

/**
 * Mes em grade. O admin clica num dia util para alternar letivo / nao letivo (feriado ou
 * recesso), num sabado para marcar reposicao, e cadastra feriado nao previsto pelo botao.
 */
export function CalendarioMes({
  ano,
  mes,
  hoje,
  registros,
  entregas,
  podeEditar,
  anoLetivo,
}: {
  ano: number;
  mes: number;
  hoje: DataISO;
  registros: Registro[];
  entregas: EntregaResumo[];
  podeEditar: boolean;
  anoLetivo: { inicio: DataISO; fim: DataISO; resumo: ResumoAnoLetivo } | null;
}) {
  const [aberto, setAberto] = useState<DataISO | null>(null);
  const [naoPrevisto, setNaoPrevisto] = useState(false);
  const dias = diasDoMes(ano, mes);
  const porData = new Map(registros.map((r) => [r.data, r]));
  const entregaPorData = new Map(entregas.map((e) => [e.data, e]));
  // Segunda = primeira coluna.
  const vazios = (diaDaSemana(dias[0]) + 6) % 7;
  const titulo = `${NOMES_MES[mes - 1].charAt(0).toUpperCase()}${NOMES_MES[mes - 1].slice(1)} de ${ano}`;
  const naoLetivos = dias.filter((d) => !ehFimDeSemana(d) && porData.get(d)?.letivo === false);
  // Contador otimista: sobe ou desce na hora; a resposta da action traz o valor do servidor.
  const [ajuste, ajustar] = useOptimistic(0, (atual: number, delta: number) => atual + delta);
  const contagem = (data: DataISO, delta: number) => {
    if (anoLetivo && delta !== 0 && dentroDoAno(data, anoLetivo)) ajustar(delta);
  };

  return (
    <>
      <CabecalhoPagina
        titulo="Calendário"
        subtitulo={`${titulo} · ${naoLetivos.length} ${naoLetivos.length === 1 ? "dia não letivo" : "dias não letivos"}`}
        acoes={
          <div className="flex flex-wrap items-center gap-2">
            {podeEditar && (
              <Button
                variante="primario"
                icone={<CalendarPlus size={16} strokeWidth={1.5} />}
                onClick={() => setNaoPrevisto(true)}
              >
                Cadastrar feriado não previsto
              </Button>
            )}
            <nav aria-label="Meses" className="flex items-center gap-1">
              <Link
                href={`/calendario?mes=${mesVizinho(ano, mes, -1)}`}
                aria-label="Mês anterior"
                className={linkVidro}
              >
                <ChevronLeft size={16} strokeWidth={1.5} />
              </Link>
              <Link
                href="/calendario"
                className="pressable focus-ring glass glass-interativo inline-flex h-10 items-center rounded-pill px-4 text-base"
              >
                Hoje
              </Link>
              <Link
                href={`/calendario?mes=${mesVizinho(ano, mes, 1)}`}
                aria-label="Próximo mês"
                className={linkVidro}
              >
                <ChevronRight size={16} strokeWidth={1.5} />
              </Link>
            </nav>
          </div>
        }
      />

      <ContadorAno anoLetivo={anoLetivo} ajuste={ajuste} podeEditar={podeEditar} />

      <section aria-label={titulo} className="surface-strong rounded-panel p-3 md:p-4">
        <div className="grid grid-cols-7 gap-1 md:gap-2">
          <div aria-hidden className="contents">
            {CABECALHO.map((d) => (
              <div
                key={d}
                className="pb-1 text-center text-xs text-secondary uppercase md:text-sm md:normal-case"
              >
                {d}
              </div>
            ))}
          </div>
          <div className="contents">
            {Array.from({ length: vazios }, (_, i) => (
              <div key={`v${i}`} aria-hidden />
            ))}
            {dias.map((data) => {
              const fimDeSemana = ehFimDeSemana(data);
              const sabado = diaDaSemana(data) === 6;
              const registro = porData.get(data);
              const reposicao = registro?.tipo === "REPOSICAO" && registro.letivo;
              const letivo = reposicao || (!fimDeSemana && registro?.letivo !== false);
              const tipo: TipoDia | null = reposicao
                ? "REPOSICAO"
                : !fimDeSemana && !letivo
                  ? (registro?.tipo ?? "FERIADO") === "LETIVO"
                    ? "FERIADO"
                    : (registro?.tipo ?? "FERIADO")
                  : null;
              const entrega = entregaPorData.get(data);
              const ehHoje = data === hoje;
              const rotulo = `${nomeDoDia(data)}, ${formatarData(data)}${
                reposicao
                  ? `, reposição com ${registro?.tipoEntregaReposicao === "LANCHE" ? "lanche" : "biscoito"}`
                  : fimDeSemana
                    ? ""
                    : letivo
                      ? ", letivo"
                      : `, não letivo${registro?.observacao ? `: ${registro.observacao}` : ""}`
              }${entrega ? ", com entrega" : ""}`;

              const conteudo = (
                <>
                  <span
                    className={cn(
                      "tabular inline-flex size-7 items-center justify-center rounded-pill text-base",
                      ehHoje && "bg-solido font-semibold text-sobre-solido",
                    )}
                  >
                    {Number(data.slice(8))}
                  </span>
                  {tipo && (
                    <span className="mt-1 line-clamp-2 hidden text-xs text-secondary md:block">
                      {tipo === "REPOSICAO"
                        ? `Reposição · ${registro?.tipoEntregaReposicao === "LANCHE" ? "lanche" : "biscoito"}`
                        : registro?.observacao || ROTULO_TIPO[tipo]}
                    </span>
                  )}
                  {entrega && (
                    <span
                      aria-hidden
                      className={cn(
                        "absolute right-2 bottom-2 size-1.5 rounded-pill",
                        entrega.status === "ENTREGUE"
                          ? "bg-success"
                          : entrega.status === "CANCELADA"
                            ? "bg-danger"
                            : "bg-tinta/70",
                      )}
                    />
                  )}
                </>
              );

              const clicavel = podeEditar && (!fimDeSemana || sabado);
              return (
                <div key={data} className="min-w-0">
                  {!clicavel ? (
                    <div
                      aria-label={fimDeSemana && !reposicao ? undefined : rotulo}
                      aria-hidden={fimDeSemana && !reposicao ? true : undefined}
                      className={cn(
                        "relative flex h-14 flex-col items-start rounded-[12px] border p-1.5 md:h-24 md:p-2",
                        fimDeSemana && !reposicao
                          ? "border-transparent text-secondary"
                          : tipo
                            ? ESTILO_TIPO[tipo as Exclude<TipoDia, "LETIVO">]
                            : "border-tinta/8 bg-tinta/4",
                      )}
                    >
                      {conteudo}
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-label={rotulo}
                      data-testid={`dia-${data}`}
                      onClick={() => setAberto(data)}
                      className={cn(
                        "pressable focus-ring relative flex h-14 w-full cursor-pointer flex-col items-start rounded-[12px] border p-1.5 text-left md:h-24 md:p-2",
                        tipo
                          ? ESTILO_TIPO[tipo as Exclude<TipoDia, "LETIVO">]
                          : fimDeSemana
                            ? "border-transparent text-secondary hover:bg-tinta/6"
                            : "border-tinta/8 bg-tinta/4 hover:bg-tinta/10",
                      )}
                    >
                      {conteudo}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <Legenda />
      </section>

      <EditarReposicao
        data={aberto && diaDaSemana(aberto) === 6 ? aberto : null}
        registro={aberto ? porData.get(aberto) : undefined}
        entrega={aberto ? entregaPorData.get(aberto) : undefined}
        onFechar={() => setAberto(null)}
        onContagem={contagem}
      />
      <EditarDia
        data={aberto && diaDaSemana(aberto) !== 6 ? aberto : null}
        registro={aberto ? porData.get(aberto) : undefined}
        entrega={aberto ? entregaPorData.get(aberto) : undefined}
        onFechar={() => setAberto(null)}
        onContagem={contagem}
      />
      {podeEditar && (
        <FeriadoNaoPrevisto
          aberto={naoPrevisto}
          hoje={hoje}
          onFechar={() => setNaoPrevisto(false)}
          onContagem={contagem}
        />
      )}
    </>
  );
}

function ContadorAno({
  anoLetivo,
  ajuste,
  podeEditar,
}: {
  anoLetivo: { inicio: DataISO; fim: DataISO; resumo: ResumoAnoLetivo } | null;
  ajuste: number;
  podeEditar: boolean;
}) {
  if (!anoLetivo) {
    return (
      <p className="surface-strong mb-3 rounded-card px-4 py-3 text-base text-secondary">
        Nenhum ano letivo cadastrado.
        {podeEditar && (
          <>
            {" "}
            <Link
              href="/configuracoes"
              className="focus-ring rounded text-primary underline underline-offset-2"
            >
              Definir em Configurações
            </Link>
          </>
        )}
      </p>
    );
  }
  const { resumo } = anoLetivo;
  const total = resumo.planejados + ajuste;
  const aviso = textoFaltaMeta(total, resumo.meta);
  return (
    <div className="mb-3 flex flex-col gap-2">
      <p
        data-testid="contador-dias"
        className="surface-strong flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-card px-4 py-3"
      >
        <span className="tabular text-md">
          <span className="sr-only">{textoDiasLetivos(total, resumo.meta)}</span>
          <span aria-hidden>
            <NumeroAnimado valor={total} /> de {resumo.meta} dias letivos
          </span>
        </span>
        <span className="tabular text-sm text-secondary">
          {resumo.cumpridos} cumpridos · {formatarData(anoLetivo.inicio)} a{" "}
          {formatarData(anoLetivo.fim)}
        </span>
      </p>
      {aviso && (
        <p
          role="alert"
          className="rounded-card border border-warning-text/40 bg-warning-text/10 px-4 py-3 text-base text-warning-text"
        >
          {aviso}
          {podeEditar && " Clique em um sábado para marcar reposição."}
        </p>
      )}
    </div>
  );
}

function Legenda() {
  const itens: Array<[string, string]> = [
    ["Feriado", ESTILO_TIPO.FERIADO],
    ["Feriado não previsto", ESTILO_TIPO.NAO_PREVISTO],
    ["Recesso", ESTILO_TIPO.RECESSO],
    ["Reposição", ESTILO_TIPO.REPOSICAO],
  ];
  return (
    <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-secondary">
      <span className="inline-flex items-center gap-1.5">
        <span className="size-1.5 rounded-pill bg-tinta/70" /> Entrega planejada
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-1.5 rounded-pill bg-success" /> Entregue
      </span>
      {itens.map(([rotulo, estilo]) => (
        <span key={rotulo} className="inline-flex items-center gap-1.5">
          <span className={cn("size-3 rounded-[4px] border", estilo)} /> {rotulo}
        </span>
      ))}
    </p>
  );
}

type Contagem = (data: DataISO, delta: number) => void;

function useSalvar(onFechar: () => void, onContagem: Contagem) {
  const router = useRouter();
  const { avisar } = useToast();
  const [pendente, iniciar] = useTransition();
  const executar = (
    acao: () => Promise<{ ok: true; mensagem?: string } | { ok: false; erro: string }>,
    sucesso: string,
    otimista?: { data: DataISO; delta: number },
  ) =>
    iniciar(async () => {
      if (otimista) onContagem(otimista.data, otimista.delta);
      const r = await acao();
      if (r.ok) {
        avisar(r.mensagem ?? sucesso, "sucesso");
        onFechar();
        router.refresh();
      } else avisar(r.erro, "erro");
    });
  return { pendente, executar };
}

function EditarDia({
  data,
  registro,
  entrega,
  onFechar,
  onContagem,
}: {
  data: DataISO | null;
  registro?: Registro;
  entrega?: EntregaResumo;
  onFechar: () => void;
  onContagem: Contagem;
}) {
  const [letivo, setLetivo] = useState(registro?.letivo !== false);
  const [tipo, setTipo] = useState<"FERIADO" | "RECESSO">(
    registro?.tipo === "RECESSO" ? "RECESSO" : "FERIADO",
  );
  const [observacao, setObservacao] = useState(registro?.observacao ?? "");
  const { pendente, executar } = useSalvar(onFechar, onContagem);
  // O formulario reinicia a cada abertura, com os dados do dia escolhido.
  useAoAbrir(data, () => {
    setLetivo(registro?.letivo !== false);
    setTipo(registro?.tipo === "RECESSO" ? "RECESSO" : "FERIADO");
    setObservacao(registro?.observacao ?? "");
  });

  const salvar = () => {
    if (!data) return;
    executar(
      () => definirDiaAcao({ data, letivo, observacao, tipo }),
      `${formatarData(data)} salvo.`,
      { data, delta: Number(letivo) - Number(registro?.letivo !== false) },
    );
  };

  const nome = data ? nomeDoDia(data) : "";

  return (
    <Modal
      aberto={data !== null}
      onFechar={onFechar}
      titulo={data ? `${nome.charAt(0).toUpperCase()}${nome.slice(1)}, ${formatarData(data)}` : ""}
      descricao={entrega ? `Entrega: ${entrega.resumo}` : "Sem entrega cadastrada."}
      rodape={
        <>
          <Button variante="fantasma" onClick={onFechar}>
            Cancelar
          </Button>
          <Button variante="primario" onClick={salvar} carregando={pendente}>
            Salvar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Switch
          rotulo="Dia letivo"
          descricao="Dia não letivo não recebe entrega."
          marcado={letivo}
          onChange={setLetivo}
        />
        {!letivo && (
          <Segmented
            rotulo="Tipo do dia"
            tamanho="sm"
            valor={tipo}
            onChange={setTipo}
            opcoes={[
              { valor: "FERIADO", rotulo: "Feriado" },
              { valor: "RECESSO", rotulo: "Recesso" },
            ]}
          />
        )}
        {!letivo && entrega && entrega.status !== "ENTREGUE" && (
          <p className="rounded-[12px] bg-danger/12 px-3 py-2 text-sm text-danger-text">
            A entrega deste dia será removida ao salvar.
          </p>
        )}
        <Input
          rotulo="Observação"
          value={observacao}
          onChange={(e) => setObservacao(e.target.value)}
          maxLength={80}
          placeholder={letivo ? "Opcional" : "Ex.: Feriado"}
        />
        <div className="flex flex-wrap gap-2">
          {SUGESTOES.map((s) => (
            <Button key={s} tamanho="sm" onClick={() => setObservacao(s)}>
              {s}
            </Button>
          ))}
        </div>
      </div>
    </Modal>
  );
}

function EditarReposicao({
  data,
  registro,
  entrega,
  onFechar,
  onContagem,
}: {
  data: DataISO | null;
  registro?: Registro;
  entrega?: EntregaResumo;
  onFechar: () => void;
  onContagem: Contagem;
}) {
  const ehReposicao = registro?.tipo === "REPOSICAO" && registro.letivo;
  const [tipoEntrega, setTipoEntrega] = useState<"LANCHE" | "BISCOITO">(
    registro?.tipoEntregaReposicao ?? "LANCHE",
  );
  const { pendente, executar } = useSalvar(onFechar, onContagem);
  useAoAbrir(data, () => setTipoEntrega(registro?.tipoEntregaReposicao ?? "LANCHE"));
  const mudouTipo = ehReposicao && tipoEntrega !== registro?.tipoEntregaReposicao;

  const marcar = () =>
    data &&
    executar(
      () => definirReposicaoAcao({ data, ativo: true, tipoEntrega }),
      "Sábado salvo.",
      ehReposicao ? undefined : { data, delta: 1 },
    );
  const desfazer = () =>
    data &&
    executar(() => definirReposicaoAcao({ data, ativo: false }), "Reposição removida.", {
      data,
      delta: -1,
    });

  return (
    <Modal
      aberto={data !== null}
      onFechar={onFechar}
      titulo={data ? `Sábado, ${formatarData(data)}` : ""}
      descricao="Sábado letivo de reposição conta para a meta de dias letivos."
      rodape={
        ehReposicao ? (
          <>
            <Button variante="fantasma" onClick={desfazer} disabled={pendente}>
              Desfazer reposição
            </Button>
            <Button
              variante="primario"
              onClick={marcar}
              carregando={pendente}
              disabled={!mudouTipo}
            >
              Salvar
            </Button>
          </>
        ) : (
          <>
            <Button variante="fantasma" onClick={onFechar}>
              Cancelar
            </Button>
            <Button variante="primario" onClick={marcar} carregando={pendente}>
              Marcar como letivo de reposição
            </Button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <span className="text-sm text-secondary">Entrega do sábado</span>
          <Segmented
            rotulo="Entrega do sábado"
            valor={tipoEntrega}
            onChange={setTipoEntrega}
            opcoes={[
              { valor: "LANCHE", rotulo: "Lanche" },
              { valor: "BISCOITO", rotulo: "Biscoito" },
            ]}
          />
          <span className="text-sm text-secondary">
            {tipoEntrega === "LANCHE"
              ? "O lanche do sábado entra na regra da semana: não repete nenhum lanche dela."
              : "Biscoito e bebida, como terça e quinta."}
          </span>
        </div>
        {entrega && entrega.status !== "ENTREGUE" && ehReposicao && (
          <p className="rounded-[12px] bg-danger/12 px-3 py-2 text-sm text-danger-text">
            A entrega planejada deste sábado ({entrega.resumo}) será removida ao desfazer a
            reposição ou trocar o tipo de entrega.
          </p>
        )}
      </div>
    </Modal>
  );
}

function FeriadoNaoPrevisto({
  aberto,
  hoje,
  onFechar,
  onContagem,
}: {
  aberto: boolean;
  hoje: DataISO;
  onFechar: () => void;
  onContagem: Contagem;
}) {
  const [data, setData] = useState<DataISO>(hoje);
  const [motivo, setMotivo] = useState<Motivo>("FERIADO_MUNICIPAL");
  const [observacao, setObservacao] = useState("");
  const [previa, setPrevia] = useState<{
    letivo: boolean;
    entrega: { resumo: string; status: string } | null;
  } | null>(null);
  const [erroPrevia, setErroPrevia] = useState<string | null>(null);
  const { pendente, executar } = useSalvar(onFechar, onContagem);
  useAoAbrir(aberto, () => {
    setData(hoje);
    setMotivo("FERIADO_MUNICIPAL");
    setObservacao("");
    setPrevia(null);
    setErroPrevia(null);
  });

  useEffect(() => {
    if (!aberto || !ehDataISO(data)) return;
    let vivo = true;
    previaDiaAcao({ data })
      .then((r) => {
        if (!vivo) return;
        if ("letivo" in r) setPrevia(r);
        else setErroPrevia(r.erro);
      })
      .catch(() => {
        if (vivo) setErroPrevia("Não foi possível consultar o dia. Tente de novo.");
      });
    return () => {
      vivo = false;
    };
  }, [aberto, data]);

  const entregue = previa?.entrega?.status === "ENTREGUE";
  const bloqueado = !previa || !previa.letivo || entregue;

  return (
    <Modal
      aberto={aberto}
      onFechar={onFechar}
      titulo="Feriado não previsto"
      descricao="O dia deixa de ser letivo. O contador de dias e a projeção de estoque são recalculados."
      rodape={
        <>
          <Button variante="fantasma" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            variante="primario"
            disabled={bloqueado}
            carregando={pendente}
            onClick={() =>
              executar(
                () => registrarFeriadoNaoPrevistoAcao({ data, motivo, observacao }),
                "Feriado cadastrado.",
                { data, delta: -1 },
              )
            }
          >
            Cadastrar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Input
          rotulo="Data"
          type="date"
          value={data}
          onChange={(e) => {
            setPrevia(null);
            setErroPrevia(null);
            setData(e.target.value);
          }}
          required
        />
        <div className="flex flex-col gap-1.5">
          <span className="text-sm text-secondary">Motivo</span>
          <div role="radiogroup" aria-label="Motivo" className="flex flex-wrap gap-2">
            {MOTIVOS.map((m) => (
              <button
                key={m.valor}
                type="button"
                role="radio"
                aria-checked={motivo === m.valor}
                onClick={() => setMotivo(m.valor)}
                className={cn(
                  "pressable focus-ring h-9 cursor-pointer rounded-pill border px-3 text-base",
                  motivo === m.valor
                    ? "border-transparent bg-solido text-sobre-solido"
                    : "border-tinta/12 bg-tinta/4 text-primary hover:bg-tinta/10",
                )}
              >
                {m.rotulo}
              </button>
            ))}
          </div>
        </div>
        <Input
          rotulo="Observação"
          value={observacao}
          onChange={(e) => setObservacao(e.target.value)}
          maxLength={120}
          placeholder="Opcional"
        />
        {erroPrevia && (
          <p
            role="alert"
            className="rounded-[12px] bg-danger/12 px-3 py-2 text-sm text-danger-text"
          >
            {erroPrevia}
          </p>
        )}
        {previa && !previa.letivo && (
          <p role="alert" className="rounded-[12px] bg-tinta/8 px-3 py-2 text-sm text-secondary">
            {formatarDiaMes(data)} não é dia letivo. Escolha um dia letivo.
          </p>
        )}
        {previa?.letivo && previa.entrega && !entregue && (
          <p
            role="alert"
            className="rounded-[12px] bg-danger/12 px-3 py-2 text-sm text-danger-text"
          >
            Existe uma entrega planejada para {formatarDiaMes(data)} ({previa.entrega.resumo}). Ela
            será cancelada.
          </p>
        )}
        {previa?.letivo && entregue && (
          <p
            role="alert"
            className="rounded-[12px] bg-danger/12 px-3 py-2 text-sm text-danger-text"
          >
            A entrega de {formatarDiaMes(data)} ({previa.entrega?.resumo}) já foi feita. Desmarque a
            entrega no Painel ou no Cardápio antes de cadastrar o feriado.
          </p>
        )}
      </div>
    </Modal>
  );
}
