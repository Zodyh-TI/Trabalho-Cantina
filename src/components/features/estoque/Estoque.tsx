"use client";

import { AlertTriangle, PackageCheck, Truck } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/Basicos";
import { Button } from "@/components/ui/Button";
import { CabecalhoPagina } from "@/components/ui/CabecalhoPagina";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Segmented } from "@/components/ui/Segmented";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { formatarData, formatarDiaMes, somarDias, type DataISO } from "@/domain/datas";
import {
  formatarNumero,
  formatarReais,
  rotuloValidade,
  type EstadoValidade,
} from "@/domain/estoque";
import type { Categoria } from "@/domain/menu-rules";
import { cn } from "@/lib/cn";
import { useChaveDeAbertura } from "@/lib/use-ao-abrir";
import {
  ajustarEstoqueAcao,
  alterarFornecedorAcao,
  criarFornecedorAcao,
  descartarLoteAcao,
  estornarRecebimentoAcao,
  marcarSolicitadoAcao,
} from "@/server/actions/negocio";
import type { Alerta, LinhaEstoque } from "@/server/estoque-consultas";
import {
  RegistrarEntrega,
  textoEntregue,
  type EntregaParaRegistro,
} from "../entrega/RegistrarEntrega";
import { GraficoEstoque, type SerieEstoque } from "./GraficoEstoque";
import { RecebimentoModal } from "./RecebimentoModal";

type Aba = "saldo" | "lotes" | "movimentacoes" | "recebimentos";
type Periodo = "30" | "90" | "ano" | "personalizado";

export interface LoteLinha {
  id: string;
  itemId: string;
  item: string;
  codigoLote: string | null;
  validade: DataISO;
  recebido: number;
  saldo: number;
  custoUnitarioCentavos: number;
  estado: EstadoValidade;
}

export interface MovimentoLinha {
  id: string;
  data: DataISO;
  tipo: "ENTRADA" | "SAIDA_ENTREGA" | "ESTORNO" | "AJUSTE" | "DESCARTE";
  item: string;
  lote: string | null;
  quantidade: number;
  motivo: string | null;
  usuario: string;
}

export interface EstoqueProps {
  hoje: DataISO;
  /** Entrega do dia atual, para o card "Entrega de hoje"; null quando nao ha. */
  entregaHoje: EntregaParaRegistro | null;
  /** Vindo do atalho "Registrar recebimento" (estoque insuficiente). */
  abrirRecebimento?: boolean;
  abaInicial?: Aba;
  admin: boolean;
  ano: { inicio: DataISO; fim: DataISO } | null;
  config: { diasAvisoValidade: number; diasAvisoCritico: number };
  linhas: LinhaEstoque[];
  lotes: LoteLinha[];
  alertas: Alerta[];
  movimentacoes: MovimentoLinha[];
  recebimentos: Array<{
    id: string;
    data: DataISO;
    fornecedor: string | null;
    documento: string | null;
    estornado: boolean;
    itens: string;
    totalCentavos: number;
  }>;
  fornecedores: Array<{
    id: string;
    nome: string;
    cnpj: string | null;
    contato: string | null;
    ativo: boolean;
  }>;
  produtos: Array<{
    id: string;
    nome: string;
    categoria: Categoria;
    custoReferenciaCentavos: number;
  }>;
  ultimosCustos: Record<string, number>;
  filtro: {
    modo: "produto" | "categoria";
    itens: string[];
    categorias: Categoria[];
    periodo: Periodo;
    de: DataISO;
    ate: DataISO;
  };
  grafico: {
    datas: DataISO[];
    series: SerieEstoque[];
    recebimentos: Array<{ data: DataISO; quantidade: number }>;
  };
}

const NOME_CATEGORIA: Record<Categoria, string> = {
  LANCHE: "Lanche",
  BEBIDA: "Bebida",
  BISCOITO: "Biscoito",
};
const TIPO_MOV: Record<MovimentoLinha["tipo"], string> = {
  ENTRADA: "Entrada",
  SAIDA_ENTREGA: "Saída (entrega)",
  ESTORNO: "Estorno",
  AJUSTE: "Ajuste",
  DESCARTE: "Descarte",
};
const TOM_VALIDADE: Record<EstadoValidade, "perigo" | "neutro" | "destaque"> = {
  VENCIDO: "perigo",
  CRITICO: "perigo",
  ATENCAO: "destaque",
  OK: "neutro",
};

export function Estoque(props: EstoqueProps) {
  const { hoje, admin, linhas, alertas } = props;
  const [aba, setAba] = useState<Aba>(props.abaInicial ?? "saldo");
  const [recebendo, setRecebendo] = useState(props.abrirRecebimento ?? false);
  const [fornecedores, setFornecedores] = useState(false);
  const [detalhe, setDetalhe] = useState<LinhaEstoque | null>(null);
  const [descartando, setDescartando] = useState<LoteLinha | null>(null);
  const [ajustando, setAjustando] = useState<LoteLinha | null>(null);
  const chaveRecebimento = useChaveDeAbertura("recebimento", recebendo);
  const chaveDescarte = useChaveDeAbertura("descarte", descartando?.id ?? null);
  const chaveAjuste = useChaveDeAbertura("ajuste", ajustando?.id ?? null);

  return (
    <>
      <CabecalhoPagina
        titulo="Estoque"
        subtitulo={`${linhas.filter((l) => l.controlado).length} produtos controlados · ${props.lotes.length} lotes com saldo`}
        acoes={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variante="vidro"
              icone={<Truck size={16} strokeWidth={1.5} />}
              onClick={() => setFornecedores(true)}
            >
              Fornecedores
            </Button>
            <Button
              variante="primario"
              icone={<PackageCheck size={16} strokeWidth={1.5} />}
              onClick={() => setRecebendo(true)}
            >
              Registrar recebimento
            </Button>
          </div>
        }
      />

      <CardEntregaHoje entrega={props.entregaHoje} hoje={hoje} />

      {alertas.length > 0 && (
        <FaixaAlertas alertas={alertas} lotes={props.lotes} onDescartar={setDescartando} />
      )}

      <section
        aria-labelledby="titulo-grafico"
        className="surface-strong mb-3 flex flex-col gap-4 rounded-panel p-4 md:p-6"
      >
        <h2 id="titulo-grafico" className="text-md">
          Estoque por dia
        </h2>
        <Filtros {...props} />
        <GraficoEstoque {...props.grafico} hoje={hoje} />
      </section>

      <section className="surface-strong rounded-panel p-4 md:p-6">
        <Segmented
          rotulo="Visão do estoque"
          valor={aba}
          onChange={setAba}
          opcoes={[
            { valor: "saldo", rotulo: "Saldo" },
            { valor: "lotes", rotulo: "Lotes e validade" },
            { valor: "movimentacoes", rotulo: "Movimentações" },
            { valor: "recebimentos", rotulo: "Recebimentos" },
          ]}
        />
        <div className="mt-4 overflow-x-auto">
          {aba === "saldo" && <TabelaSaldo linhas={linhas} onAbrir={setDetalhe} />}
          {aba === "lotes" && (
            <TabelaLotes
              lotes={props.lotes}
              config={props.config}
              admin={admin}
              onDescartar={setDescartando}
              onAjustar={setAjustando}
            />
          )}
          {aba === "movimentacoes" && <TabelaMovimentos movimentos={props.movimentacoes} />}
          {aba === "recebimentos" && (
            <TabelaRecebimentos recebimentos={props.recebimentos} admin={admin} />
          )}
        </div>
      </section>

      <RecebimentoModal
        key={chaveRecebimento}
        aberto={recebendo}
        onFechar={() => setRecebendo(false)}
        hoje={hoje}
        produtos={props.produtos}
        fornecedores={props.fornecedores}
        ultimosCustos={props.ultimosCustos}
      />
      <PainelFornecedores
        aberto={fornecedores}
        onFechar={() => setFornecedores(false)}
        fornecedores={props.fornecedores}
      />
      <DetalheItem
        linha={detalhe}
        lotes={props.lotes.filter((l) => l.itemId === detalhe?.id)}
        movimentos={props.movimentacoes.filter((m) => m.item === detalhe?.nome).slice(0, 20)}
        onFechar={() => setDetalhe(null)}
        onDescartar={(l) => {
          setDetalhe(null);
          setDescartando(l);
        }}
      />
      <Descartar key={chaveDescarte} lote={descartando} onFechar={() => setDescartando(null)} />
      {admin && <Ajustar key={chaveAjuste} lote={ajustando} onFechar={() => setAjustando(null)} />}
    </>
  );
}

// Entrega de hoje ---------------------------------------------------------------------

const ROTULO_STATUS = { PLANEJADA: "Planejada", ENTREGUE: "Entregue", CANCELADA: "Cancelada" };
const TOM_STATUS = { PLANEJADA: "neutro", ENTREGUE: "sucesso", CANCELADA: "perigo" } as const;

/** Card do topo: entrega de hoje com a quantidade planejada e o registro da entregue. */
function CardEntregaHoje({
  entrega,
  hoje,
}: {
  entrega: EntregaParaRegistro | null;
  hoje: DataISO;
}) {
  const diferenca = entrega ? textoEntregue(entrega) : null;
  return (
    <section
      aria-labelledby="titulo-entrega-hoje"
      data-testid="entrega-hoje"
      className="surface-strong mb-3 flex flex-wrap items-center justify-between gap-4 rounded-panel p-4 md:p-6"
    >
      <div className="min-w-0">
        <h2 id="titulo-entrega-hoje" className="text-md">
          Entrega de hoje
        </h2>
        {entrega ? (
          <>
            <p className="mt-1 truncate text-base">
              <span data-testid="principal-hoje">{entrega.principal.nome}</span> e{" "}
              {entrega.bebida.nome}
            </p>
            <p className="tabular text-sm text-secondary">
              {formatarNumero(entrega.planejada)} planejados
              {entrega.status === "ENTREGUE" &&
                entrega.quantidadePrincipal !== null &&
                ` · ${formatarNumero(entrega.quantidadePrincipal)} ${
                  entrega.principal.categoria === "BISCOITO" ? "biscoitos" : "lanches"
                } e ${formatarNumero(entrega.quantidadeBebida ?? 0)} bebidas entregues`}
            </p>
            {diferenca && (
              <p className="tabular text-sm text-warning-text" data-testid="diferenca-entrega">
                {diferenca}
              </p>
            )}
          </>
        ) : (
          <p className="mt-1 text-base text-secondary">
            Sem entrega cadastrada para {formatarDiaMes(hoje)}.
          </p>
        )}
      </div>
      {entrega && (
        <div className="flex flex-wrap items-center gap-2">
          <Badge tom={TOM_STATUS[entrega.status]}>{ROTULO_STATUS[entrega.status]}</Badge>
          <RegistrarEntrega entrega={entrega} tamanho="md" />
        </div>
      )}
    </section>
  );
}

// Alertas -----------------------------------------------------------------------------

function FaixaAlertas({
  alertas,
  lotes,
  onDescartar,
}: {
  alertas: Alerta[];
  lotes: LoteLinha[];
  onDescartar: (l: LoteLinha) => void;
}) {
  const router = useRouter();
  const { avisar } = useToast();
  const [pendente, iniciar] = useTransition();
  const solicitar = (itemId: string) =>
    iniciar(async () => {
      const r = await marcarSolicitadoAcao({ itemId });
      avisar(r.ok ? (r.mensagem ?? "Marcado.") : r.erro, r.ok ? "sucesso" : "erro");
      if (r.ok) router.refresh();
    });
  return (
    <section aria-label="Alertas de estoque" className="mb-3 flex flex-col gap-2">
      {alertas.map((a) => {
        const lote = a.loteId ? lotes.find((l) => l.id === a.loteId) : undefined;
        return (
          <div
            key={a.id}
            role="alert"
            data-testid={`alerta-${a.tipo.toLowerCase()}`}
            className={cn(
              "flex flex-wrap items-center justify-between gap-3 rounded-card border px-4 py-3 text-base",
              a.critico
                ? "border-danger/45 bg-danger/10 text-danger-text"
                : "border-warning-text/40 bg-warning-text/10 text-warning-text",
            )}
          >
            <p className="flex min-w-0 items-start gap-2">
              <AlertTriangle size={16} strokeWidth={1.5} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                {a.titulo && <strong className="font-semibold">{a.titulo} </strong>}
                {a.texto}
              </span>
            </p>
            {a.podeSolicitar && a.itemId && (
              <Button
                tamanho="sm"
                variante="vidro"
                disabled={pendente}
                onClick={() => solicitar(a.itemId!)}
              >
                Marcar como solicitado
              </Button>
            )}
            {lote && a.tipo === "VENCIDO" && (
              <Button tamanho="sm" variante="vidro" onClick={() => onDescartar(lote)}>
                Descartar vencido
              </Button>
            )}
          </div>
        );
      })}
    </section>
  );
}

// Filtros do grafico (na URL) -----------------------------------------------------------

function Filtros({ hoje, ano, linhas, filtro }: EstoqueProps) {
  const router = useRouter();
  const caminho = usePathname();
  const [busca, setBusca] = useState("");
  const [de, setDe] = useState(filtro.de);
  const [ate, setAte] = useState(filtro.ate);
  const aplicar = (novo: Partial<EstoqueProps["filtro"]>) => {
    const f = { ...filtro, ...novo };
    const p = new URLSearchParams();
    p.set("modo", f.modo);
    if (f.modo === "produto") p.set("itens", f.itens.join(","));
    else p.set("categorias", f.categorias.join(","));
    p.set("periodo", f.periodo);
    p.set("de", f.de);
    p.set("ate", f.ate);
    router.replace(`${caminho}?${p.toString()}`, { scroll: false });
  };
  const periodo = (valor: Periodo) => {
    if (valor === "30")
      aplicar({ periodo: valor, de: somarDias(hoje, -15), ate: somarDias(hoje, 15) });
    else if (valor === "90")
      aplicar({ periodo: valor, de: somarDias(hoje, -45), ate: somarDias(hoje, 45) });
    else if (valor === "ano" && ano) aplicar({ periodo: valor, de: ano.inicio, ate: ano.fim });
    else aplicar({ periodo: "personalizado" });
  };
  const alternar = <T extends string>(lista: T[], v: T) =>
    lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v];
  const visiveis = linhas.filter((l) => l.nome.toLowerCase().includes(busca.trim().toLowerCase()));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          rotulo="Modo do gráfico"
          tamanho="sm"
          valor={filtro.modo}
          onChange={(modo) => aplicar({ modo })}
          opcoes={[
            { valor: "produto", rotulo: "Por produto" },
            { valor: "categoria", rotulo: "Por categoria" },
          ]}
        />
        <Segmented
          rotulo="Período"
          tamanho="sm"
          valor={filtro.periodo}
          onChange={periodo}
          opcoes={[
            { valor: "30", rotulo: "30 dias" },
            { valor: "90", rotulo: "90 dias" },
            ...(ano ? [{ valor: "ano" as const, rotulo: "Ano letivo" }] : []),
            { valor: "personalizado", rotulo: "Personalizado" },
          ]}
        />
      </div>
      {filtro.periodo === "personalizado" && (
        <div className="flex flex-wrap items-end gap-2">
          <Input rotulo="De" type="date" value={de} onChange={(e) => setDe(e.target.value)} />
          <Input rotulo="Até" type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
          <Button
            tamanho="sm"
            variante="vidro"
            onClick={() => de && ate && de <= ate && aplicar({ de, ate })}
          >
            Aplicar
          </Button>
        </div>
      )}
      {filtro.modo === "produto" ? (
        <div className="flex flex-col gap-2">
          <div className="max-w-xs">
            <Input
              rotulo="Buscar produto"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </div>
          <div role="group" aria-label="Produtos no gráfico" className="flex flex-wrap gap-1.5">
            {visiveis.map((l) => (
              <Chip
                key={l.id}
                ativo={filtro.itens.includes(l.id)}
                onClick={() => aplicar({ itens: alternar(filtro.itens, l.id) })}
              >
                {l.nome}
              </Chip>
            ))}
          </div>
        </div>
      ) : (
        <div role="group" aria-label="Categorias no gráfico" className="flex flex-wrap gap-1.5">
          {(["LANCHE", "BEBIDA", "BISCOITO"] as const).map((c) => (
            <Chip
              key={c}
              ativo={filtro.categorias.includes(c)}
              onClick={() => aplicar({ categorias: alternar(filtro.categorias, c) })}
            >
              {NOME_CATEGORIA[c]}
            </Chip>
          ))}
        </div>
      )}
    </div>
  );
}

function Chip({
  ativo,
  onClick,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      className={cn(
        "pressable focus-ring h-8 cursor-pointer rounded-pill border px-3 text-sm",
        ativo
          ? "border-transparent bg-solido text-sobre-solido"
          : "border-tinta/12 bg-tinta/4 hover:bg-tinta/10",
      )}
    >
      {children}
    </button>
  );
}

// Tabelas -------------------------------------------------------------------------------

const th = "py-2 pr-3 text-left text-sm font-medium text-secondary whitespace-nowrap";
const td = "py-2.5 pr-3 whitespace-nowrap";

function TabelaSaldo({
  linhas,
  onAbrir,
}: {
  linhas: LinhaEstoque[];
  onAbrir: (l: LinhaEstoque) => void;
}) {
  return (
    <table className="w-full min-w-[860px] text-base" data-testid="tabela-saldo">
      <thead>
        <tr className="border-b border-line">
          <th className={th}>Produto</th>
          <th className={th}>Categoria</th>
          <th className={cn(th, "text-right")}>Saldo (un.)</th>
          <th className={cn(th, "text-right")}>Consumo médio/dia letivo</th>
          <th className={cn(th, "text-right")}>Cobertura (dias letivos)</th>
          <th className={th}>Ruptura prevista</th>
          <th className={th}>Próxima validade</th>
          <th className={th}>Estado</th>
        </tr>
      </thead>
      <tbody>
        {linhas.map((l) => (
          <tr
            key={l.id}
            tabIndex={0}
            onClick={() => onAbrir(l)}
            onKeyDown={(e) =>
              (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onAbrir(l))
            }
            className="focus-ring cursor-pointer border-b border-line last:border-0 hover:bg-tinta/4"
            aria-label={`Abrir ${l.nome}`}
          >
            <td className={cn(td, "font-medium")}>{l.nome}</td>
            <td className={cn(td, "text-secondary")}>{NOME_CATEGORIA[l.categoria]}</td>
            <td className={cn(td, "tabular text-right")}>
              {l.controlado ? formatarNumero(l.saldo) : "–"}
            </td>
            <td className={cn(td, "tabular text-right")}>
              {formatarNumero(Math.round(l.consumoMedio))}
              {l.estimada && <span className="text-secondary"> (estimado)</span>}
            </td>
            <td className={cn(td, "tabular text-right")}>
              {!l.controlado
                ? "–"
                : l.coberturaAteFim
                  ? "Até o fim do ano"
                  : formatarNumero(l.cobertura)}
            </td>
            <td className={cn(td, "tabular")}>{l.ruptura ? formatarData(l.ruptura) : "–"}</td>
            <td className={cn(td, "tabular")}>
              {l.proximaValidade ? formatarData(l.proximaValidade) : "–"}
            </td>
            <td className={td}>
              {!l.controlado ? (
                <Badge>Sem recebimento</Badge>
              ) : l.aviso === "CRITICO" ? (
                <Badge tom="perigo">Repor agora</Badge>
              ) : l.aviso === "AVISO" ? (
                <Badge tom="perigo">Solicitar reposição</Badge>
              ) : l.aviso === "SOLICITADO" ? (
                <Badge tom="destaque">Solicitado</Badge>
              ) : (
                <Badge tom="sucesso">OK</Badge>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TabelaLotes({
  lotes,
  config,
  admin,
  onDescartar,
  onAjustar,
}: {
  lotes: LoteLinha[];
  config: EstoqueProps["config"];
  admin: boolean;
  onDescartar: (l: LoteLinha) => void;
  onAjustar: (l: LoteLinha) => void;
}) {
  if (lotes.length === 0)
    return <p className="py-8 text-center text-secondary">Nenhum lote com saldo.</p>;
  return (
    <table className="w-full min-w-[760px] text-base">
      <thead>
        <tr className="border-b border-line">
          <th className={th}>Produto</th>
          <th className={th}>Lote</th>
          <th className={th}>Validade</th>
          <th className={th}>Estado</th>
          <th className={cn(th, "text-right")}>Saldo</th>
          <th className={cn(th, "text-right")}>Custo un.</th>
          <th className={th}>
            <span className="sr-only">Ações</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {lotes.map((l) => (
          <tr key={l.id} className="border-b border-line last:border-0">
            <td className={cn(td, "font-medium")}>{l.item}</td>
            <td className={cn(td, "text-secondary")}>{l.codigoLote ?? "–"}</td>
            <td className={cn(td, "tabular")}>{formatarData(l.validade)}</td>
            <td className={td}>
              <Badge tom={TOM_VALIDADE[l.estado]}>
                {rotuloValidade(l.estado, config.diasAvisoValidade, config.diasAvisoCritico)}
              </Badge>
            </td>
            <td className={cn(td, "tabular text-right")}>{formatarNumero(l.saldo)}</td>
            <td className={cn(td, "tabular text-right")}>
              {formatarReais(l.custoUnitarioCentavos)}
            </td>
            <td className={td}>
              <div className="flex justify-end gap-2">
                <Button tamanho="sm" variante="fantasma" onClick={() => onDescartar(l)}>
                  {l.estado === "VENCIDO" ? "Descartar vencido" : "Descartar"}
                </Button>
                {admin && (
                  <Button tamanho="sm" variante="fantasma" onClick={() => onAjustar(l)}>
                    Ajustar
                  </Button>
                )}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TabelaMovimentos({ movimentos }: { movimentos: MovimentoLinha[] }) {
  if (movimentos.length === 0)
    return <p className="py-8 text-center text-secondary">Nenhuma movimentação.</p>;
  return (
    <table className="w-full min-w-[760px] text-base">
      <thead>
        <tr className="border-b border-line">
          <th className={th}>Data</th>
          <th className={th}>Tipo</th>
          <th className={th}>Produto</th>
          <th className={th}>Lote</th>
          <th className={cn(th, "text-right")}>Quantidade</th>
          <th className={th}>Motivo</th>
          <th className={th}>Por</th>
        </tr>
      </thead>
      <tbody>
        {movimentos.map((m) => (
          <tr key={m.id} className="border-b border-line last:border-0">
            <td className={cn(td, "tabular")}>{formatarDiaMes(m.data)}</td>
            <td className={td}>{TIPO_MOV[m.tipo]}</td>
            <td className={td}>{m.item}</td>
            <td className={cn(td, "text-secondary")}>{m.lote ?? "–"}</td>
            <td
              className={cn(
                td,
                "tabular text-right",
                m.quantidade < 0 ? "text-danger-text" : "text-success-text",
              )}
            >
              {m.quantidade > 0 ? "+" : ""}
              {formatarNumero(m.quantidade)}
            </td>
            <td className={cn(td, "max-w-56 truncate text-secondary")}>{m.motivo ?? ""}</td>
            <td className={cn(td, "text-secondary")}>{m.usuario}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TabelaRecebimentos({
  recebimentos,
  admin,
}: {
  recebimentos: EstoqueProps["recebimentos"];
  admin: boolean;
}) {
  const router = useRouter();
  const { avisar } = useToast();
  const [pendente, iniciar] = useTransition();
  if (recebimentos.length === 0)
    return <p className="py-8 text-center text-secondary">Nenhum recebimento.</p>;
  return (
    <table className="w-full min-w-[760px] text-base">
      <thead>
        <tr className="border-b border-line">
          <th className={th}>Data</th>
          <th className={th}>Fornecedor</th>
          <th className={th}>Documento</th>
          <th className={th}>Produtos</th>
          <th className={cn(th, "text-right")}>Total</th>
          <th className={th}>
            <span className="sr-only">Ações</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {recebimentos.map((r) => (
          <tr
            key={r.id}
            className={cn("border-b border-line last:border-0", r.estornado && "opacity-60")}
          >
            <td className={cn(td, "tabular")}>{formatarData(r.data)}</td>
            <td className={td}>{r.fornecedor ?? "–"}</td>
            <td className={cn(td, "text-secondary")}>{r.documento ?? "–"}</td>
            <td className={cn(td, "max-w-72 truncate")}>{r.itens}</td>
            <td className={cn(td, "tabular text-right")}>{formatarReais(r.totalCentavos)}</td>
            <td className={td}>
              {r.estornado ? (
                <Badge>Estornado</Badge>
              ) : (
                admin && (
                  <Button
                    tamanho="sm"
                    variante="fantasma"
                    disabled={pendente}
                    onClick={() =>
                      iniciar(async () => {
                        const res = await estornarRecebimentoAcao({ id: r.id });
                        avisar(
                          res.ok ? (res.mensagem ?? "Estornado.") : res.erro,
                          res.ok ? "sucesso" : "erro",
                        );
                        if (res.ok) router.refresh();
                      })
                    }
                  >
                    Estornar
                  </Button>
                )
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// Modais ---------------------------------------------------------------------------------

function DetalheItem({
  linha,
  lotes,
  movimentos,
  onFechar,
  onDescartar,
}: {
  linha: LinhaEstoque | null;
  lotes: LoteLinha[];
  movimentos: MovimentoLinha[];
  onFechar: () => void;
  onDescartar: (l: LoteLinha) => void;
}) {
  return (
    <Modal
      aberto={linha !== null}
      onFechar={onFechar}
      titulo={linha?.nome ?? ""}
      descricao={
        linha
          ? `Saldo ${formatarNumero(linha.saldo)} · consumo médio ${formatarNumero(Math.round(linha.consumoMedio))} por dia letivo${linha.ruptura ? ` · ruptura prevista em ${formatarData(linha.ruptura)}` : ""}`
          : undefined
      }
    >
      <div className="flex flex-col gap-4">
        <div>
          <h3 className="mb-2 text-sm text-secondary">Lotes com saldo</h3>
          {lotes.length === 0 ? (
            <p className="text-secondary">Nenhum lote com saldo.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {lotes.map((l) => (
                <li
                  key={l.id}
                  className="inset-fill flex items-center justify-between gap-2 rounded-[12px] px-3 py-2"
                >
                  <span className="tabular">
                    {l.codigoLote ? `Lote ${l.codigoLote} · ` : ""}vence{" "}
                    {formatarDiaMes(l.validade)} · {formatarNumero(l.saldo)} un.
                  </span>
                  <Button tamanho="sm" variante="fantasma" onClick={() => onDescartar(l)}>
                    Descartar
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="mb-2 text-sm text-secondary">Últimas movimentações</h3>
          <TabelaMovimentos movimentos={movimentos} />
        </div>
      </div>
    </Modal>
  );
}

function useAcao(onFechar: () => void) {
  const router = useRouter();
  const { avisar } = useToast();
  const [erro, setErro] = useState<string | null>(null);
  const [tremer, setTremer] = useState(0);
  const [pendente, iniciar] = useTransition();
  const executar = (
    acao: () => Promise<{ ok: true; mensagem?: string } | { ok: false; erro: string }>,
  ) =>
    iniciar(async () => {
      const r = await acao();
      if (r.ok) {
        avisar(r.mensagem ?? "Feito.", "sucesso");
        onFechar();
        router.refresh();
      } else {
        setErro(r.erro);
        setTremer((n) => n + 1);
      }
    });
  return { erro, tremer, pendente, executar };
}

function Descartar({ lote, onFechar }: { lote: LoteLinha | null; onFechar: () => void }) {
  const [motivo, setMotivo] = useState<"VENCIDO" | "AVARIADO" | "OUTRO">(
    lote?.estado === "VENCIDO" ? "VENCIDO" : "AVARIADO",
  );
  const [quantidade, setQuantidade] = useState(lote ? String(lote.saldo) : "");
  const [observacao, setObservacao] = useState("");
  const { erro, tremer, pendente, executar } = useAcao(onFechar);
  return (
    <Modal
      aberto={lote !== null}
      onFechar={onFechar}
      titulo="Descartar"
      descricao={
        lote
          ? `${lote.item}${lote.codigoLote ? ` · lote ${lote.codigoLote}` : ""} · saldo ${formatarNumero(lote.saldo)}`
          : undefined
      }
      largura="sm"
      rodape={
        <>
          <Button variante="fantasma" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            variante="perigo"
            carregando={pendente}
            onClick={() =>
              lote &&
              executar(() =>
                descartarLoteAcao({
                  loteId: lote.id,
                  quantidade: Number(quantidade),
                  motivo,
                  observacao,
                }),
              )
            }
          >
            Descartar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Segmented
          rotulo="Motivo do descarte"
          valor={motivo}
          onChange={setMotivo}
          opcoes={[
            { valor: "VENCIDO", rotulo: "Vencido" },
            { valor: "AVARIADO", rotulo: "Avariado" },
            { valor: "OUTRO", rotulo: "Outro" },
          ]}
        />
        <Input
          rotulo="Quantidade"
          inputMode="numeric"
          value={quantidade}
          onChange={(e) => setQuantidade(e.target.value.replace(/\D/g, ""))}
          erro={erro}
          tremer={tremer}
        />
        <Input
          rotulo="Observação"
          value={observacao}
          maxLength={200}
          placeholder="Opcional"
          onChange={(e) => setObservacao(e.target.value)}
        />
      </div>
    </Modal>
  );
}

function Ajustar({ lote, onFechar }: { lote: LoteLinha | null; onFechar: () => void }) {
  const [quantidade, setQuantidade] = useState("");
  const [motivo, setMotivo] = useState("");
  const { erro, tremer, pendente, executar } = useAcao(onFechar);
  return (
    <Modal
      aberto={lote !== null}
      onFechar={onFechar}
      titulo="Ajustar estoque"
      descricao={
        lote
          ? `${lote.item}${lote.codigoLote ? ` · lote ${lote.codigoLote}` : ""} · saldo ${formatarNumero(lote.saldo)}. Use número negativo para tirar.`
          : undefined
      }
      largura="sm"
      rodape={
        <>
          <Button variante="fantasma" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            variante="primario"
            carregando={pendente}
            onClick={() =>
              lote &&
              executar(() =>
                ajustarEstoqueAcao({ loteId: lote.id, quantidade: Number(quantidade), motivo }),
              )
            }
          >
            Ajustar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Input
          rotulo="Quantidade (+ ou -)"
          inputMode="numeric"
          value={quantidade}
          onChange={(e) => setQuantidade(e.target.value.replace(/[^\d-]/g, ""))}
        />
        <Input
          rotulo="Motivo"
          value={motivo}
          maxLength={200}
          required
          onChange={(e) => setMotivo(e.target.value)}
          erro={erro}
          tremer={tremer}
        />
      </div>
    </Modal>
  );
}

function PainelFornecedores({
  aberto,
  onFechar,
  fornecedores,
}: {
  aberto: boolean;
  onFechar: () => void;
  fornecedores: EstoqueProps["fornecedores"];
}) {
  const router = useRouter();
  const { avisar } = useToast();
  const [nome, setNome] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [contato, setContato] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const cadastrar = () =>
    iniciar(async () => {
      const r = await criarFornecedorAcao({ nome, cnpj, contato });
      if (r.ok) {
        avisar(r.mensagem ?? "Fornecedor cadastrado.", "sucesso");
        setNome("");
        setCnpj("");
        setContato("");
        setErro(null);
        router.refresh();
      } else setErro(r.erro);
    });
  return (
    <Modal
      aberto={aberto}
      onFechar={onFechar}
      titulo="Fornecedores"
      descricao="Usados no registro de recebimento."
    >
      <div className="flex flex-col gap-4">
        <ul className="flex flex-col gap-1.5">
          {fornecedores.length === 0 && (
            <li className="text-secondary">Nenhum fornecedor cadastrado.</li>
          )}
          {fornecedores.map((f) => (
            <li
              key={f.id}
              className="inset-fill flex items-center justify-between gap-3 rounded-[12px] px-3 py-2"
            >
              <span className="min-w-0">
                <span className="block truncate">{f.nome}</span>
                {(f.cnpj || f.contato) && (
                  <span className="block truncate text-sm text-secondary">
                    {[f.cnpj, f.contato].filter(Boolean).join(" · ")}
                  </span>
                )}
              </span>
              <Switch
                rotulo={`${f.nome} ativo`}
                marcado={f.ativo}
                onChange={(ativo) =>
                  iniciar(async () => {
                    const r = await alterarFornecedorAcao({ id: f.id, ativo });
                    if (r.ok) router.refresh();
                    else avisar(r.erro, "erro");
                  })
                }
              />
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <h3 className="text-sm text-secondary">Novo fornecedor</h3>
          <Input
            rotulo="Nome"
            value={nome}
            maxLength={80}
            onChange={(e) => setNome(e.target.value)}
            erro={erro}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              rotulo="CNPJ"
              value={cnpj}
              maxLength={18}
              placeholder="Opcional"
              onChange={(e) => setCnpj(e.target.value)}
            />
            <Input
              rotulo="Contato"
              value={contato}
              maxLength={120}
              placeholder="Opcional"
              onChange={(e) => setContato(e.target.value)}
            />
          </div>
          <div>
            <Button variante="vidro" onClick={cadastrar} carregando={pendente}>
              Cadastrar fornecedor
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
