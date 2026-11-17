"use client";

import { CalendarRange, ChevronLeft, ChevronRight, Copy, Eraser } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Badge } from "@/components/ui/Basicos";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Seletor } from "@/components/ui/Seletor";
import { useToast } from "@/components/ui/Toast";
import {
  copiarSemana1,
  diaEditavel,
  doMes,
  gerarMes,
  impactoNoEstoque,
  limparMes,
  rotuloComProblemas,
  semanasDoMes,
  validarMes,
} from "@/domain/cardapio-mes";
import { NOMES_MES, formatarDiaMes, nomeDoDia, type DataISO } from "@/domain/datas";
import {
  GeracaoImpossivel,
  ehLetivo,
  opcoesDoCampo,
  tipoDoDia,
  type Calendario,
  type Campo,
  type EntregaPlano,
  type ItemCardapio,
  type OpcoesRegras,
} from "@/domain/menu-rules";
import { cn } from "@/lib/cn";
import { salvarMesAcao } from "@/server/actions/negocio";
import {
  RegistrarEntrega,
  textoEntregue,
  type EntregaParaRegistro,
} from "./entrega/RegistrarEntrega";

interface DiaPlano {
  itemPrincipalId: string | null;
  bebidaId: string | null;
}

export interface EntregaMes {
  data: DataISO;
  itemPrincipalId: string;
  bebidaId: string;
  status: "PLANEJADA" | "ENTREGUE" | "CANCELADA";
  /** Quantidade planejada e realmente entregue (so em ENTREGUE). */
  planejada: number;
  quantidadePrincipal: number | null;
}

function mesVizinho(ano: number, mes: number, delta: number): string {
  return new Date(Date.UTC(ano, mes - 1 + delta, 1)).toISOString().slice(0, 7);
}

const linkVidro =
  "pressable focus-ring glass glass-interativo inline-flex h-10 items-center justify-center rounded-pill";

/**
 * Programacao do mes inteiro por Semana 1 a 4 (e 5). Dias do mes vizinho aparecem
 * esmaecidos e somente leitura, mas contam para a regra R4 da semana deles.
 */
export function MonthPlanner({
  ano,
  mes,
  hoje,
  calendario,
  observacoes,
  itens,
  entregas,
  opcoes,
  saldos,
  alunosPorDia,
  aviso,
  registroHoje,
}: {
  ano: number;
  mes: number;
  hoje: DataISO;
  calendario: Calendario;
  observacoes: Record<DataISO, string>;
  itens: ItemCardapio[];
  entregas: EntregaMes[];
  opcoes: OpcoesRegras;
  saldos: Record<string, number>;
  alunosPorDia: number;
  aviso: string | null;
  /** Entrega de hoje, para "Registrar entrega" na celula do dia. */
  registroHoje?: EntregaParaRegistro | null;
}) {
  const router = useRouter();
  const { avisar } = useToast();
  const semanas = useMemo(() => semanasDoMes(ano, mes, calendario), [ano, mes, calendario]);
  const porId = useMemo(() => new Map(itens.map((i) => [i.id, i])), [itens]);
  const porData = useMemo(() => new Map(entregas.map((e) => [e.data, e])), [entregas]);
  const entregues = useMemo(
    () => new Set(entregas.filter((e) => e.status === "ENTREGUE").map((e) => e.data)),
    [entregas],
  );
  const inicial = useMemo(
    () =>
      Object.fromEntries(
        entregas.map((e) => [e.data, { itemPrincipalId: e.itemPrincipalId, bebidaId: e.bebidaId }]),
      ) as Record<DataISO, DiaPlano>,
    [entregas],
  );
  const [plano, setPlano] = useState<Record<DataISO, DiaPlano>>(inicial);
  const [impacto, setImpacto] = useState<string | null>(null);
  const [limpando, setLimpando] = useState(false);
  const [pendente, iniciar] = useTransition();

  const paraEntregas = (p: Record<DataISO, DiaPlano>): EntregaPlano[] =>
    Object.entries(p).map(([data, d]) => ({
      data,
      itemPrincipal: d.itemPrincipalId ? (porId.get(d.itemPrincipalId) ?? null) : null,
      bebida: d.bebidaId ? (porId.get(d.bebidaId) ?? null) : null,
    }));
  const deEntregas = (lista: EntregaPlano[]): Record<DataISO, DiaPlano> =>
    Object.fromEntries(
      lista.map((e) => [
        e.data,
        { itemPrincipalId: e.itemPrincipal?.id ?? null, bebidaId: e.bebida?.id ?? null },
      ]),
    );

  const planoEntregas = useMemo(() => paraEntregas(plano), [plano]); // eslint-disable-line react-hooks/exhaustive-deps
  const validacao = useMemo(
    () => validarMes(planoEntregas, semanas, ano, mes, calendario, opcoes),
    [planoEntregas, semanas, ano, mes, calendario, opcoes],
  );
  const problemas = [...validacao.values()].flat();
  const pendencias = problemas.filter((v) => v.pendente).length;
  const erros = problemas.filter((v) => !v.pendente).length;
  const alterado = JSON.stringify(plano) !== JSON.stringify(inicial);
  const editavel = (d: DataISO) => diaEditavel(d, ano, mes, calendario, entregues);
  const mostrarImpacto = (p: Record<DataISO, DiaPlano>) =>
    setImpacto(
      impactoNoEstoque(
        paraEntregas(p),
        semanas,
        ano,
        mes,
        alunosPorDia,
        new Map(Object.entries(saldos)),
      ).texto,
    );

  const gerar = () => {
    try {
      const completo = gerarMes(
        ano,
        mes,
        calendario,
        itens.filter((i) => i.ativo !== false),
        planoEntregas.filter((e) => e.itemPrincipal && e.bebida),
        entregues,
        undefined,
        opcoes,
      );
      const novo = deEntregas(completo);
      setPlano(novo);
      mostrarImpacto(novo);
    } catch (erro) {
      avisar(
        erro instanceof GeracaoImpossivel ? erro.message : "Não foi possível gerar o mês.",
        "erro",
      );
    }
  };

  const copiar = () => {
    const novo = deEntregas(copiarSemana1(planoEntregas, semanas, ano, mes, calendario, entregues));
    setPlano(novo);
  };

  const limpar = () => {
    setPlano(deEntregas(limparMes(planoEntregas, ano, mes, calendario, entregues)));
    setImpacto(null);
    setLimpando(false);
  };

  const salvar = () =>
    iniciar(async () => {
      const dias = Object.entries(plano)
        .filter(([d, v]) => editavel(d) && (v.itemPrincipalId || v.bebidaId))
        .map(([data, d]) => ({ data, itemPrincipalId: d.itemPrincipalId, bebidaId: d.bebidaId }));
      const r = await salvarMesAcao({ ano, mes, dias });
      if (r.ok) {
        avisar(`Mês salvo. ${r.salvas} ${r.salvas === 1 ? "entrega" : "entregas"}.`, "sucesso");
        mostrarImpacto(plano);
        router.refresh();
      } else avisar(r.erro, "erro");
    });

  const alterar = (data: DataISO, campo: Campo, id: string) =>
    setPlano((p) => {
      const atual = p[data] ?? { itemPrincipalId: null, bebidaId: null };
      return {
        ...p,
        [data]: { ...atual, [campo === "bebida" ? "bebidaId" : "itemPrincipalId"]: id },
      };
    });

  const temSabado = semanas.some((s) => s.dias.length > 5);
  const colunas = ["Seg", "Ter", "Qua", "Qui", "Sex", ...(temSabado ? ["Sáb"] : [])];
  const nomeMes = `${NOMES_MES[mes - 1].charAt(0).toUpperCase()}${NOMES_MES[mes - 1].slice(1)} de ${ano}`;

  return (
    <section aria-label={`Cardápio de ${nomeMes}`} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Meses" className="flex items-center gap-1">
          <Link
            href={`/cardapio?visao=mes&mes=${mesVizinho(ano, mes, -1)}`}
            aria-label="Mês anterior"
            className={cn(linkVidro, "size-10")}
          >
            <ChevronLeft size={16} strokeWidth={1.5} />
          </Link>
          <Link href="/cardapio?visao=mes" className={cn(linkVidro, "px-4 text-base")}>
            Mês atual
          </Link>
          <Link
            href={`/cardapio?visao=mes&mes=${mesVizinho(ano, mes, 1)}`}
            aria-label="Próximo mês"
            className={cn(linkVidro, "size-10")}
          >
            <ChevronRight size={16} strokeWidth={1.5} />
          </Link>
          <h2 className="ml-2 text-md">{nomeMes}</h2>
        </nav>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variante="vidro"
            icone={<CalendarRange size={16} strokeWidth={1.5} />}
            onClick={gerar}
          >
            Gerar mês
          </Button>
          <Button
            variante="vidro"
            icone={<Copy size={16} strokeWidth={1.5} />}
            onClick={copiar}
            disabled={semanas.length < 2}
          >
            Copiar Semana 1 para as demais
          </Button>
          <Button
            variante="fantasma"
            icone={<Eraser size={16} strokeWidth={1.5} />}
            onClick={() => setLimpando(true)}
          >
            Limpar mês
          </Button>
          <Button
            variante="primario"
            onClick={salvar}
            carregando={pendente}
            disabled={!alterado || erros > 0}
            title={
              erros > 0
                ? "Corrija os problemas antes de salvar."
                : !alterado
                  ? "Nenhuma alteração para salvar."
                  : undefined
            }
          >
            Salvar mês
          </Button>
        </div>
      </div>

      {aviso && (
        <p
          role="alert"
          className="rounded-card border border-warning-text/40 bg-warning-text/10 px-4 py-3 text-base text-warning-text"
        >
          {aviso}
        </p>
      )}
      <p
        role="status"
        aria-live="polite"
        className="text-base text-secondary"
        data-testid="estado-mes"
      >
        {erros > 0
          ? `${erros} ${erros === 1 ? "problema" : "problemas"} no mês.`
          : pendencias > 0
            ? `${pendencias} ${pendencias === 1 ? "dia letivo sem cardápio" : "dias letivos sem cardápio"}.`
            : alterado
              ? "Mês válido. Alterações ainda não salvas."
              : "Mês salvo."}
        {impacto && (
          <span className="block text-primary" data-testid="impacto-estoque">
            {impacto}
          </span>
        )}
      </p>

      <div className="surface-strong overflow-x-auto rounded-panel p-3 md:p-4">
        <table className="w-full min-w-[920px] table-fixed border-separate border-spacing-1.5">
          <thead>
            <tr>
              <th className="w-40 text-left text-sm font-medium text-secondary">Semana</th>
              {colunas.map((c) => (
                <th key={c} className="text-left text-sm font-medium text-secondary">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {semanas.map((semana) => {
              const violacoes = validacao.get(semana.numero) ?? [];
              const rotulo = rotuloComProblemas(semana, violacoes);
              const comProblema = violacoes.some((v) => !v.pendente);
              return (
                <tr key={semana.segunda} data-testid={`semana-${semana.numero}`}>
                  <th
                    scope="row"
                    className={cn(
                      "align-top text-left text-sm font-medium",
                      comProblema ? "text-danger-text" : "text-primary",
                    )}
                  >
                    {rotulo.includes("problema") ? (
                      <>
                        Semana {semana.numero}
                        <span className="block text-xs">{rotulo.split(" · ")[1]}</span>
                      </>
                    ) : (
                      <>
                        Semana {semana.numero}
                        <span className="block text-xs text-secondary">
                          {rotulo.split(" · ")[1]}
                        </span>
                      </>
                    )}
                  </th>
                  {colunas.map((_, i) => {
                    const data = semana.dias[i];
                    if (!data) return <td key={i} />;
                    return (
                      <Celula
                        key={data}
                        data={data}
                        doMes={doMes(data, ano, mes)}
                        letivo={ehLetivo(data, calendario)}
                        editavel={editavel(data)}
                        entregue={entregues.has(data)}
                        observacao={observacoes[data]}
                        valor={plano[data]}
                        porId={porId}
                        violacoes={violacoes.filter((v) => v.data === data && !v.pendente)}
                        opcoesCampo={(campo) =>
                          opcoesDoCampo(data, campo, planoEntregas, itens, opcoes, calendario).map(
                            (o) => ({
                              valor: o.item.id,
                              rotulo: o.item.nome,
                              desabilitado: o.desabilitado,
                              dica: o.motivo,
                            }),
                          )
                        }
                        tipo={tipoDoDia(data, calendario)}
                        onAlterar={alterar}
                        hoje={hoje}
                        registro={data === hoje ? (registroHoje ?? undefined) : undefined}
                        diferenca={(() => {
                          const e = porData.get(data);
                          return e?.status === "ENTREGUE" ? textoEntregue(e) : null;
                        })()}
                      />
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Modal
        aberto={limpando}
        onFechar={() => setLimpando(false)}
        titulo="Limpar mês"
        descricao="Remove o cardápio dos dias ainda não entregues deste mês. Nada é gravado até salvar."
        largura="sm"
        rodape={
          <>
            <Button variante="fantasma" onClick={() => setLimpando(false)}>
              Cancelar
            </Button>
            <Button variante="perigo" onClick={limpar}>
              Limpar
            </Button>
          </>
        }
      >
        <p className="text-base text-secondary">
          Dias entregues e do mês vizinho ficam como estão.
        </p>
      </Modal>
    </section>
  );
}

function Celula({
  data,
  doMes: doMesAtual,
  letivo,
  editavel,
  entregue,
  observacao,
  valor,
  porId,
  violacoes,
  opcoesCampo,
  tipo,
  onAlterar,
  hoje,
  registro,
  diferenca,
}: {
  data: DataISO;
  doMes: boolean;
  letivo: boolean;
  editavel: boolean;
  entregue: boolean;
  observacao?: string;
  valor?: DiaPlano;
  porId: Map<string, ItemCardapio>;
  violacoes: Array<{ mensagem: string; campo?: Campo }>;
  opcoesCampo: (
    campo: Campo,
  ) => Array<{ valor: string; rotulo: string; desabilitado: boolean; dica?: string }>;
  tipo: "LANCHE" | "BISCOITO" | null;
  onAlterar: (data: DataISO, campo: Campo, id: string) => void;
  hoje: DataISO;
  registro?: EntregaParaRegistro;
  diferenca?: string | null;
}) {
  const nome = nomeDoDia(data);
  const principal = valor?.itemPrincipalId ? porId.get(valor.itemPrincipalId)?.nome : undefined;
  const bebida = valor?.bebidaId ? porId.get(valor.bebidaId)?.nome : undefined;
  const erro = violacoes.length > 0;
  return (
    <td
      data-testid={`mes-${data}`}
      className={cn(
        "rounded-[12px] border p-2 align-top",
        // Mes vizinho: esmaecido pelo fundo e pela borda, com texto secundario (AA),
        // nunca por opacidade (que derrubaria o contraste).
        !doMesAtual
          ? "border-dashed border-tinta/10 bg-transparent text-secondary"
          : !letivo
            ? "border-dashed border-tinta/20"
            : erro
              ? "border-danger/60 bg-danger/6"
              : "border-tinta/8 bg-tinta/4",
      )}
    >
      <p className="mb-1.5 flex items-center justify-between text-xs text-secondary">
        <span className={cn("tabular", data === hoje && "font-semibold text-primary")}>
          {formatarDiaMes(data)}
        </span>
        {entregue && <Badge tom="sucesso">Entregue</Badge>}
      </p>
      {!letivo ? (
        <p className="text-sm text-secondary">{observacao || "Não letivo"}</p>
      ) : !editavel ? (
        <div className="text-sm">
          <p className="truncate">{principal ?? "–"}</p>
          <p className="truncate text-secondary">{bebida ?? ""}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <Seletor
            rotulo={`${tipo === "BISCOITO" ? "Biscoito" : "Lanche"} de ${nome} ${formatarDiaMes(data)}`}
            opcoes={opcoesCampo("itemPrincipal")}
            valor={valor?.itemPrincipalId ?? null}
            onChange={(id) => onAlterar(data, "itemPrincipal", id)}
            placeholder={tipo === "BISCOITO" ? "Biscoito" : "Lanche"}
            invalido={violacoes.some((v) => v.campo === "itemPrincipal")}
          />
          <Seletor
            rotulo={`Bebida de ${nome} ${formatarDiaMes(data)}`}
            opcoes={opcoesCampo("bebida")}
            valor={valor?.bebidaId ?? null}
            onChange={(id) => onAlterar(data, "bebida", id)}
            placeholder="Bebida"
            invalido={violacoes.some((v) => v.campo === "bebida")}
          />
        </div>
      )}
      {diferenca && (
        <p className="tabular mt-1 text-xs text-warning-text" data-testid={`diferenca-${data}`}>
          {diferenca}
        </p>
      )}
      {registro && (registro.status === "PLANEJADA" || registro.status === "ENTREGUE") && (
        <div className="mt-2">
          <RegistrarEntrega entrega={registro} />
        </div>
      )}
      {violacoes.map((v, i) => (
        <p key={`${v.mensagem}-${i}`} className="mt-1 text-xs text-danger-text">
          {v.mensagem}
        </p>
      ))}
    </td>
  );
}
