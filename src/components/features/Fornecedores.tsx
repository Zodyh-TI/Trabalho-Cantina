"use client";

import { FileDown, Package, Plus, ReceiptText, Trash2, Truck, Wallet } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { EstadoVazio } from "@/components/ui/Basicos";
import { Button, IconButton } from "@/components/ui/Button";
import { CabecalhoPagina } from "@/components/ui/CabecalhoPagina";
import { CabecalhoPainel } from "@/components/ui/GlassPanel";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Segmented } from "@/components/ui/Segmented";
import { Seletor } from "@/components/ui/Seletor";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { formatarData, formatarDiaMes, nomeDoDia } from "@/domain/datas";
import { formatarMoeda, lerPreco, totalDaCompra } from "@/domain/fornecedores";
import { DUR_BASE, EASE_OUT } from "@/lib/motion";
import { useMovimento } from "@/lib/use-movimento";
import {
  alterarFornecedorAcao,
  criarFornecedorAcao,
  excluirCompraAcao,
  registrarCompraAcao,
} from "@/server/actions/negocio";
import type { DadosFornecedores } from "@/server/fornecedores-service";
import { LineChart } from "./LineChart";
import { MetricCard } from "./painel/MetricCard";

const CATEGORIA: Record<string, string> = {
  LANCHE: "Lanche",
  BEBIDA: "Bebida",
  BISCOITO: "Biscoito",
};

/** Variacao percentual contra o periodo anterior, com 1 casa. */
function variacao(atual: number, anterior: number): string {
  if (anterior === 0)
    return atual ? "Sem base nos 7 dias anteriores" : "Igual aos 7 dias anteriores";
  const p = Math.round(((atual - anterior) / anterior) * 1000) / 10;
  if (p === 0) return "Igual aos 7 dias anteriores";
  return `${p > 0 ? "+" : ""}${String(p).replace(".", ",")}% contra os 7 dias anteriores`;
}

/** Valor do eixo em reais, sem centavos quando redondo. */
function moedaCurta(centavos: number): string {
  return centavos % 100 === 0
    ? formatarMoeda(centavos).replace(/,00$/, "")
    : formatarMoeda(centavos);
}

export function Fornecedores({ dados }: { dados: DadosFornecedores }) {
  const [periodo, setPeriodo] = useState<"7" | "30">("7");
  const [novo, setNovo] = useState(false);
  const { semana, semanaAnterior } = dados;
  const ativos = dados.fornecedores.filter((f) => f.ativo);
  const serie = periodo === "7" ? semana.porDia : dados.mes.porDia;

  return (
    <>
      <CabecalhoPagina
        titulo="Fornecedores"
        subtitulo={`Últimos 7 dias · ${formatarDiaMes(semana.inicio)} a ${formatarDiaMes(semana.fim)}`}
        acoes={
          <>
            <Button icone={<Plus size={16} strokeWidth={1.5} />} onClick={() => setNovo(true)}>
              Novo fornecedor
            </Button>
            <a
              href="/fornecedores/relatorio"
              download
              className="pressable focus-ring glass glass-tint-accent glass-interativo inline-flex h-10 items-center gap-2 rounded-pill px-4 text-base font-medium text-white"
            >
              <FileDown size={16} strokeWidth={1.5} aria-hidden />
              Gerar PDF (7 dias)
            </a>
          </>
        }
      />

      <section aria-label="Resumo" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <MetricCard
          indice={0}
          titulo="Total cobrado (7 dias)"
          icone={<Wallet size={16} strokeWidth={1.5} />}
          tendencia={semana.porDia.map((d) => d.totalCentavos)}
          rodape={
            <p className="text-sm text-secondary">
              {variacao(semana.totalCentavos, semanaAnterior.totalCentavos)}
            </p>
          }
        >
          <p className="tabular text-xl font-semibold">{formatarMoeda(semana.totalCentavos)}</p>
        </MetricCard>
        <MetricCard
          indice={1}
          titulo="Unidades recebidas (7 dias)"
          icone={<Package size={16} strokeWidth={1.5} />}
          tendencia={semana.porDia.map((d) => d.quantidade)}
          rodape={
            <p className="text-sm text-secondary">
              {semana.lancamentos} {semana.lancamentos === 1 ? "lançamento" : "lançamentos"}
            </p>
          }
        >
          <p className="tabular text-xl font-semibold">
            {semana.quantidade.toLocaleString("pt-BR")}
          </p>
        </MetricCard>
        <MetricCard
          indice={2}
          titulo="Fornecedores ativos"
          icone={<Truck size={16} strokeWidth={1.5} />}
          rodape={
            <p className="truncate text-sm text-secondary">
              {semana.porFornecedor[0]
                ? `Maior gasto: ${semana.porFornecedor[0].nome}`
                : "Nenhuma cobrança nos 7 dias"}
            </p>
          }
        >
          <p className="tabular text-xl font-semibold">{ativos.length}</p>
        </MetricCard>
      </section>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
        <section
          aria-labelledby="titulo-gasto"
          className="entrada surface-strong flex flex-col gap-6 rounded-panel p-6 lg:col-span-2"
          style={{ animationDelay: "120ms" }}
        >
          <CabecalhoPainel
            id="titulo-gasto"
            titulo="Gasto por dia"
            legenda="Soma de quantidade x preço unitário das cobranças de cada dia."
            acao={
              <Segmented
                rotulo="Período do gráfico"
                tamanho="sm"
                valor={periodo}
                onChange={setPeriodo}
                opcoes={[
                  { valor: "7", rotulo: "7 dias" },
                  { valor: "30", rotulo: "30 dias" },
                ]}
              />
            }
          />
          <LineChart
            key={periodo}
            rotulos={serie.map((d) => formatarDiaMes(d.data))}
            rotulosCurtos={serie.map((d) => formatarDiaMes(d.data).slice(0, 2))}
            legendas={periodo === "7" ? serie.map((d) => nomeDoDia(d.data).slice(0, 3)) : undefined}
            destaque={serie.length - 1}
            formatar={moedaCurta}
            minimoTeto={100}
            altura={300}
            series={[
              { nome: "Gasto", tom: "principal", valores: serie.map((d) => d.totalCentavos) },
            ]}
            descricao={`Gasto com fornecedores por dia, últimos ${periodo} dias`}
          />
        </section>

        <RegistrarCobranca dados={dados} />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Lancamentos dados={dados} />
        <ListaFornecedores dados={dados} onNovo={() => setNovo(true)} />
      </div>

      <NovoFornecedor aberto={novo} onFechar={() => setNovo(false)} />
    </>
  );
}

function RegistrarCobranca({ dados }: { dados: DadosFornecedores }) {
  const router = useRouter();
  const { avisar } = useToast();
  const [pendente, iniciar] = useTransition();
  const ativos = dados.fornecedores.filter((f) => f.ativo);
  const [fornecedorId, setFornecedorId] = useState<string | null>(null);
  const [itemId, setItemId] = useState<string | null>(null);
  const [data, setData] = useState(dados.hoje);
  const [quantidade, setQuantidade] = useState("");
  const [preco, setPreco] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  const qtd = Number(quantidade);
  const centavos = lerPreco(preco);
  const total = Number.isInteger(qtd) && qtd > 0 && centavos ? qtd * centavos : null;

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fornecedorId) return setErro("Escolha o fornecedor.");
    if (!itemId) return setErro("Escolha o item.");
    if (!Number.isInteger(qtd) || qtd < 1) return setErro("Quantidade em unidades inteiras.");
    if (!centavos) return setErro("Preço inválido. Use o formato 2,50.");
    setErro(null);
    iniciar(async () => {
      const r = await registrarCompraAcao({
        data,
        fornecedorId,
        itemId,
        quantidade: qtd,
        precoUnitarioCentavos: centavos,
      });
      if (r.ok) {
        avisar(r.mensagem ?? "Cobrança registrada.", "sucesso");
        setQuantidade("");
        setPreco("");
        router.refresh();
      } else setErro(r.erro);
    });
  };

  return (
    <section
      aria-labelledby="titulo-registrar"
      className="entrada surface-strong flex flex-col gap-4 rounded-panel p-6"
      style={{ animationDelay: "160ms" }}
    >
      <CabecalhoPainel
        id="titulo-registrar"
        titulo="Registrar cobrança"
        legenda="Preço e quantidade cobrados por um fornecedor."
      />
      {ativos.length === 0 ? (
        <EstadoVazio frase="Cadastre um fornecedor para registrar cobranças." />
      ) : (
        <form onSubmit={enviar} className="flex flex-col gap-3" noValidate>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-secondary">Fornecedor</span>
            <Seletor
              rotulo="Fornecedor"
              valor={fornecedorId}
              onChange={setFornecedorId}
              opcoes={ativos.map((f) => ({ valor: f.id, rotulo: f.nome }))}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-secondary">Item</span>
            <Seletor
              rotulo="Item"
              valor={itemId}
              onChange={setItemId}
              opcoes={dados.itens.map((i) => ({
                valor: i.id,
                rotulo: `${i.nome} · ${CATEGORIA[i.categoria] ?? i.categoria}`,
              }))}
            />
          </div>
          <Input
            rotulo="Data"
            type="date"
            value={data}
            max={dados.hoje}
            onChange={(e) => setData(e.target.value)}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              rotulo="Quantidade"
              inputMode="numeric"
              placeholder="0"
              value={quantidade}
              onChange={(e) => setQuantidade(e.target.value.replace(/\D/g, ""))}
              required
            />
            <Input
              rotulo="Preço unitário (R$)"
              inputMode="decimal"
              placeholder="0,00"
              value={preco}
              onChange={(e) => setPreco(e.target.value)}
              required
            />
          </div>
          <div className="flex items-center justify-between rounded-[12px] bg-tinta/5 px-3 py-2.5">
            <span className="text-sm text-secondary">Total</span>
            <span className="tabular text-md font-semibold">
              {total ? formatarMoeda(total) : "R$ 0,00"}
            </span>
          </div>
          {erro && (
            <p role="alert" className="text-sm text-danger-text">
              {erro}
            </p>
          )}
          <Button type="submit" variante="primario" carregando={pendente}>
            Registrar cobrança
          </Button>
        </form>
      )}
    </section>
  );
}

function Lancamentos({ dados }: { dados: DadosFornecedores }) {
  const router = useRouter();
  const t = useMovimento();
  const { avisar } = useToast();
  const [excluindo, setExcluindo] = useState<string | null>(null);
  const [, iniciar] = useTransition();
  const alvo = dados.recentes.find((c) => c.id === excluindo);

  return (
    <section
      aria-labelledby="titulo-lancamentos"
      className="entrada surface-strong flex flex-col gap-4 rounded-panel p-6 lg:col-span-2"
      style={{ animationDelay: "200ms" }}
    >
      <CabecalhoPainel
        id="titulo-lancamentos"
        titulo="Lançamentos recentes"
        legenda="Últimos 30 dias."
      />
      {dados.recentes.length === 0 ? (
        <EstadoVazio frase="Nenhuma cobrança registrada nos últimos 30 dias." />
      ) : (
        <div className="-mx-2 overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-base">
            <thead>
              <tr className="text-sm text-secondary">
                <th scope="col" className="px-2 py-2 font-medium">
                  Data
                </th>
                <th scope="col" className="px-2 py-2 font-medium">
                  Fornecedor
                </th>
                <th scope="col" className="px-2 py-2 font-medium">
                  Item
                </th>
                <th scope="col" className="px-2 py-2 text-right font-medium">
                  Qtd.
                </th>
                <th scope="col" className="px-2 py-2 text-right font-medium">
                  Preço un.
                </th>
                <th scope="col" className="px-2 py-2 text-right font-medium">
                  Total
                </th>
                <th scope="col" className="w-10 px-2 py-2">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <AnimatePresence initial={false}>
                {dados.recentes.map((c) => (
                  <m.tr
                    key={c.id}
                    layout="position"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={t({ duration: DUR_BASE, ease: EASE_OUT })}
                    className="border-t border-tinta/6"
                  >
                    <td className="tabular px-2 py-2.5 whitespace-nowrap text-secondary">
                      {formatarDiaMes(c.data)}
                    </td>
                    <td className="max-w-[180px] truncate px-2 py-2.5">{c.fornecedor}</td>
                    <td className="max-w-[180px] truncate px-2 py-2.5">{c.item}</td>
                    <td className="tabular px-2 py-2.5 text-right">
                      {c.quantidade.toLocaleString("pt-BR")}
                    </td>
                    <td className="tabular px-2 py-2.5 text-right whitespace-nowrap text-secondary">
                      {formatarMoeda(c.precoUnitarioCentavos)}
                    </td>
                    <td className="tabular px-2 py-2.5 text-right font-semibold whitespace-nowrap">
                      {formatarMoeda(totalDaCompra(c))}
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      <IconButton
                        rotulo={`Excluir lançamento de ${c.item} em ${formatarDiaMes(c.data)}`}
                        tamanho="sm"
                        onClick={() => setExcluindo(c.id)}
                      >
                        <Trash2 size={16} strokeWidth={1.5} />
                      </IconButton>
                    </td>
                  </m.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      )}

      <Modal
        aberto={Boolean(alvo)}
        onFechar={() => setExcluindo(null)}
        titulo="Excluir lançamento"
        descricao={
          alvo
            ? `${alvo.quantidade} x ${alvo.item} de ${alvo.fornecedor} em ${formatarData(alvo.data)}, total ${formatarMoeda(totalDaCompra(alvo))}.`
            : undefined
        }
        rodape={
          <>
            <Button variante="fantasma" onClick={() => setExcluindo(null)}>
              Voltar
            </Button>
            <Button
              variante="perigo"
              onClick={() => {
                const id = excluindo;
                setExcluindo(null);
                iniciar(async () => {
                  const r = await excluirCompraAcao({ id });
                  avisar(r.ok ? (r.mensagem ?? "Excluído.") : r.erro, r.ok ? "sucesso" : "erro");
                  if (r.ok) router.refresh();
                });
              }}
            >
              Excluir
            </Button>
          </>
        }
      >
        <p className="text-base text-secondary">Essa ação não pode ser desfeita.</p>
      </Modal>
    </section>
  );
}

function ListaFornecedores({ dados, onNovo }: { dados: DadosFornecedores; onNovo: () => void }) {
  return (
    <section
      aria-labelledby="titulo-fornecedores"
      className="entrada surface-strong flex flex-col gap-4 rounded-panel p-6"
      style={{ animationDelay: "240ms" }}
    >
      <CabecalhoPainel
        id="titulo-fornecedores"
        titulo="Fornecedores"
        legenda="Total cobrado nos últimos 30 dias."
      />
      {dados.fornecedores.length === 0 ? (
        <EstadoVazio
          frase="Nenhum fornecedor cadastrado."
          acao={
            <Button variante="primario" onClick={onNovo}>
              Novo fornecedor
            </Button>
          }
        />
      ) : (
        <ul className="flex flex-col">
          {dados.fornecedores.map((f) => (
            <LinhaFornecedor key={f.id} fornecedor={f} />
          ))}
        </ul>
      )}
    </section>
  );
}

function LinhaFornecedor({ fornecedor: f }: { fornecedor: DadosFornecedores["fornecedores"][0] }) {
  const router = useRouter();
  const { avisar } = useToast();
  const [ativo, setAtivo] = useState(f.ativo);
  const [, iniciar] = useTransition();
  const cnpj = f.cnpj?.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");

  return (
    <li className="flex flex-col gap-2 border-t border-tinta/6 py-3 first:border-t-0 first:pt-0">
      <Switch
        rotulo={f.nome}
        descricao={[cnpj, f.contato].filter(Boolean).join(" · ") || undefined}
        marcado={ativo}
        onChange={(valor) => {
          setAtivo(valor);
          iniciar(async () => {
            const r = await alterarFornecedorAcao({ id: f.id, ativo: valor });
            if (r.ok) {
              avisar(`${f.nome} ${valor ? "ativado" : "desativado"}.`, "sucesso");
              router.refresh();
            } else {
              setAtivo(!valor);
              avisar(r.erro, "erro");
            }
          });
        }}
      />
      <p className="flex items-center gap-1.5 text-sm text-secondary">
        <ReceiptText size={16} strokeWidth={1.5} aria-hidden />
        <span className="tabular">{formatarMoeda(f.total30DiasCentavos)}</span>
      </p>
    </li>
  );
}

function NovoFornecedor({ aberto, onFechar }: { aberto: boolean; onFechar: () => void }) {
  const router = useRouter();
  const { avisar } = useToast();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  return (
    <Modal aberto={aberto} onFechar={onFechar} titulo="Novo fornecedor">
      <form
        className="flex flex-col gap-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const form = e.currentTarget;
          iniciar(async () => {
            const r = await criarFornecedorAcao({
              nome: String(f.get("nome") ?? ""),
              cnpj: String(f.get("cnpj") ?? ""),
              contato: String(f.get("contato") ?? ""),
            });
            if (r.ok) {
              setErro(null);
              form.reset();
              avisar(r.mensagem ?? "Fornecedor cadastrado.", "sucesso");
              onFechar();
              router.refresh();
            } else setErro(r.erro);
          });
        }}
      >
        <Input rotulo="Nome" name="nome" required data-autofocus maxLength={80} />
        <Input
          rotulo="CNPJ"
          name="cnpj"
          dica="Opcional. Só números ou com pontuação."
          maxLength={18}
        />
        <Input
          rotulo="Contato"
          name="contato"
          dica="Opcional. Telefone, e-mail ou responsável."
          maxLength={120}
        />
        {erro && (
          <p role="alert" className="text-sm text-danger-text">
            {erro}
          </p>
        )}
        <div className="mt-2 flex justify-end gap-2">
          <Button variante="fantasma" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" variante="primario" carregando={pendente}>
            Cadastrar
          </Button>
        </div>
      </form>
    </Modal>
  );
}
