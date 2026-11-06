"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { CabecalhoPagina } from "@/components/ui/CabecalhoPagina";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import {
  NOMES_MES,
  diaDaSemana,
  diasDoMes,
  ehFimDeSemana,
  formatarData,
  nomeDoDia,
  type DataISO,
} from "@/domain/datas";
import { cn } from "@/lib/cn";
import { definirDiaAcao } from "@/server/actions/negocio";

interface Registro {
  data: DataISO;
  letivo: boolean;
  observacao: string | null;
}

interface EntregaResumo {
  data: DataISO;
  status: "PLANEJADA" | "ENTREGUE" | "CANCELADA";
  resumo: string;
}

const CABECALHO = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
const SUGESTOES = ["Feriado", "Conselho de classe", "Recesso", "Reunião pedagógica"];

function mesVizinho(ano: number, mes: number, delta: number): string {
  const d = new Date(Date.UTC(ano, mes - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

/** Mes em grade. Clicar em um dia util alterna letivo / nao letivo com observacao. */
export function CalendarioMes({
  ano,
  mes,
  hoje,
  registros,
  entregas,
}: {
  ano: number;
  mes: number;
  hoje: DataISO;
  registros: Registro[];
  entregas: EntregaResumo[];
}) {
  const [aberto, setAberto] = useState<DataISO | null>(null);
  const dias = diasDoMes(ano, mes);
  const porData = new Map(registros.map((r) => [r.data, r]));
  const entregaPorData = new Map(entregas.map((e) => [e.data, e]));
  // Segunda = primeira coluna.
  const vazios = (diaDaSemana(dias[0]) + 6) % 7;
  const titulo = `${NOMES_MES[mes - 1].charAt(0).toUpperCase()}${NOMES_MES[mes - 1].slice(1)} de ${ano}`;
  const naoLetivos = dias.filter((d) => !ehFimDeSemana(d) && porData.get(d)?.letivo === false);

  return (
    <>
      <CabecalhoPagina
        titulo="Calendário"
        subtitulo={`${titulo} · ${naoLetivos.length} ${naoLetivos.length === 1 ? "dia não letivo" : "dias não letivos"}`}
        acoes={
          <nav aria-label="Meses" className="flex items-center gap-1">
            <Link
              href={`/calendario?mes=${mesVizinho(ano, mes, -1)}`}
              aria-label="Mês anterior"
              className="pressable focus-ring glass inline-flex size-10 items-center justify-center rounded-pill hover:bg-glass-hover"
            >
              <ChevronLeft size={16} strokeWidth={1.5} />
            </Link>
            <Link
              href="/calendario"
              className="pressable focus-ring glass inline-flex h-10 items-center rounded-pill px-4 text-base hover:bg-glass-hover"
            >
              Hoje
            </Link>
            <Link
              href={`/calendario?mes=${mesVizinho(ano, mes, 1)}`}
              aria-label="Próximo mês"
              className="pressable focus-ring glass inline-flex size-10 items-center justify-center rounded-pill hover:bg-glass-hover"
            >
              <ChevronRight size={16} strokeWidth={1.5} />
            </Link>
          </nav>
        }
      />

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
              const registro = porData.get(data);
              const letivo = !fimDeSemana && registro?.letivo !== false;
              const entrega = entregaPorData.get(data);
              const ehHoje = data === hoje;
              const rotulo = `${nomeDoDia(data)}, ${formatarData(data)}${
                fimDeSemana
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
                      ehHoje && "bg-white font-semibold text-[#16171a]",
                    )}
                  >
                    {Number(data.slice(8))}
                  </span>
                  {!fimDeSemana && !letivo && (
                    <span className="mt-1 line-clamp-2 hidden text-xs text-secondary md:block">
                      {registro?.observacao || "Não letivo"}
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
                            : "bg-white/70",
                      )}
                    />
                  )}
                </>
              );

              return (
                <div key={data} className="min-w-0">
                  {fimDeSemana ? (
                    <div
                      aria-hidden
                      className="relative flex h-14 flex-col items-start rounded-[12px] p-1.5 text-secondary opacity-60 md:h-24 md:p-2"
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
                        letivo
                          ? "border-white/8 bg-white/4 hover:bg-white/10"
                          : "border-dashed border-white/20 bg-transparent text-secondary hover:bg-white/6",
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
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-pill bg-white/70" /> Entrega planejada
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-pill bg-success" /> Entregue
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-3 rounded-[4px] border border-dashed border-white/30" /> Não
            letivo
          </span>
        </p>
      </section>

      <EditarDia
        key={aberto ?? "fechado"}
        data={aberto}
        registro={aberto ? porData.get(aberto) : undefined}
        entrega={aberto ? entregaPorData.get(aberto) : undefined}
        onFechar={() => setAberto(null)}
      />
    </>
  );
}

function EditarDia({
  data,
  registro,
  entrega,
  onFechar,
}: {
  data: DataISO | null;
  registro?: Registro;
  entrega?: EntregaResumo;
  onFechar: () => void;
}) {
  const router = useRouter();
  const { avisar } = useToast();
  const [letivo, setLetivo] = useState(registro?.letivo !== false);
  const [observacao, setObservacao] = useState(registro?.observacao ?? "");
  const [pendente, iniciar] = useTransition();

  const salvar = () => {
    if (!data) return;
    iniciar(async () => {
      const r = await definirDiaAcao({ data, letivo, observacao });
      if (r.ok) {
        avisar(r.mensagem ?? `${formatarData(data)} salvo.`, "sucesso");
        onFechar();
        router.refresh();
      } else avisar(r.erro, "erro");
    });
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
