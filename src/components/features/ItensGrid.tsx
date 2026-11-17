"use client";

import { useMovimento } from "@/lib/use-movimento";
import { Pencil, Plus } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge, EstadoVazio } from "@/components/ui/Basicos";
import { Button, IconButton } from "@/components/ui/Button";
import { CabecalhoPagina } from "@/components/ui/CabecalhoPagina";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Segmented } from "@/components/ui/Segmented";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { ROTULO_UNIDADE, type UnidadeItem } from "@/domain/catalogo";
import { centavosParaTexto, formatarReais, lerReais } from "@/domain/estoque";
import type { Categoria, ItemCardapio } from "@/domain/menu-rules";
import { cn } from "@/lib/cn";
import { useChaveDeAbertura } from "@/lib/use-ao-abrir";
import { gravarPreferencia } from "@/lib/cookies";
import { DUR_BASE, EASE_OUT } from "@/lib/motion";
import { atualizarItemAcao, criarItemAcao } from "@/server/actions/negocio";

export type ItemCompleto = Required<ItemCardapio> & {
  unidade: UnidadeItem;
  custoReferenciaCentavos: number;
};

type Filtro = "TODOS" | Categoria;

const ROTULO_CATEGORIA: Record<Categoria, string> = {
  LANCHE: "Lanche",
  BEBIDA: "Bebida",
  BISCOITO: "Biscoito",
};

const ORDEM: Record<Categoria, number> = { LANCHE: 0, BEBIDA: 1, BISCOITO: 2 };

const FAIXA: Record<Categoria, string> = {
  LANCHE: "var(--categoria-lanche)",
  BEBIDA: "var(--categoria-bebida)",
  BISCOITO: "var(--categoria-biscoito)",
};

/** Grade de cards por categoria, com faixa de cor suave no topo. */
export function ItensGrid({
  itens,
  filtroInicial,
  podeEditar,
  aviso,
}: {
  itens: ItemCompleto[];
  filtroInicial: Filtro;
  /** So admin cadastra, edita e desativa itens. */
  podeEditar: boolean;
  /** Aviso do catalogo (ex.: menos de 3 lanches ativos). */
  aviso: string | null;
}) {
  const [filtro, setFiltro] = useState<Filtro>(filtroInicial);
  const t = useMovimento();
  const [editando, setEditando] = useState<ItemCompleto | "novo" | null>(null);
  const chaveForm = useChaveDeAbertura(
    "item",
    editando === null || editando === "novo" ? editando : editando.id,
  );
  const visiveis = itens
    .filter((i) => filtro === "TODOS" || i.categoria === filtro)
    .sort(
      (a, b) => ORDEM[a.categoria] - ORDEM[b.categoria] || a.nome.localeCompare(b.nome, "pt-BR"),
    );
  const ativos = itens.filter((i) => i.ativo).length;

  return (
    <>
      <CabecalhoPagina
        titulo="Itens"
        subtitulo={`${ativos} de ${itens.length} itens ativos`}
        acoes={
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              rotulo="Categoria"
              valor={filtro}
              onChange={(v) => {
                setFiltro(v);
                gravarPreferencia({ ultimaAba: v });
              }}
              opcoes={[
                { valor: "TODOS", rotulo: "Todos" },
                { valor: "LANCHE", rotulo: "Lanches" },
                { valor: "BEBIDA", rotulo: "Bebidas" },
                { valor: "BISCOITO", rotulo: "Biscoitos" },
              ]}
            />
            {podeEditar && (
              <Button
                variante="primario"
                icone={<Plus size={16} strokeWidth={1.5} />}
                onClick={() => setEditando("novo")}
              >
                Novo item
              </Button>
            )}
          </div>
        }
      />
      {aviso && (
        <p
          role="alert"
          className="mb-3 rounded-card border border-warning-text/40 bg-warning-text/10 px-4 py-3 text-base text-warning-text"
        >
          {aviso}
        </p>
      )}

      {visiveis.length === 0 ? (
        <section className="surface-strong rounded-panel">
          <EstadoVazio frase="Nenhum item nesta categoria." />
        </section>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <AnimatePresence initial={false} mode="popLayout">
            {visiveis.map((item, i) => (
              <m.li
                key={item.id}
                layout="position"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96, transition: t({ duration: 0.12 }) }}
                transition={t({ duration: DUR_BASE, ease: EASE_OUT, delay: Math.min(i, 8) * 0.02 })}
              >
                <CardItem item={item} podeEditar={podeEditar} onEditar={() => setEditando(item)} />
              </m.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      <FormItem key={chaveForm} item={editando} onFechar={() => setEditando(null)} />
    </>
  );
}

function CardItem({
  item,
  podeEditar,
  onEditar,
}: {
  item: ItemCompleto;
  podeEditar: boolean;
  onEditar: () => void;
}) {
  const router = useRouter();
  const { avisar } = useToast();
  const [ativo, setAtivo] = useState(item.ativo);
  const [pendente, iniciar] = useTransition();

  const alternar = (valor: boolean) => {
    setAtivo(valor);
    iniciar(async () => {
      const r = await atualizarItemAcao({ id: item.id, ativo: valor });
      if (r.ok) {
        avisar(`${item.nome} ${valor ? "ativado" : "desativado"}.`, "sucesso");
        router.refresh();
      } else {
        setAtivo(!valor);
        avisar(r.erro, "erro");
      }
    });
  };

  return (
    <article
      data-testid={`item-${item.nome}`}
      className={cn(
        "surface-strong relative flex h-full flex-col overflow-hidden rounded-card",
        !ativo && "opacity-70",
      )}
    >
      <div aria-hidden className="h-10" style={{ background: FAIXA[item.categoria] }} />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-md">{item.nome}</h2>
            <p className="text-sm text-secondary">
              {ROTULO_CATEGORIA[item.categoria]} · {ROTULO_UNIDADE[item.unidade]} ·{" "}
              <span className="tabular">{formatarReais(item.custoReferenciaCentavos)}</span>
            </p>
          </div>
          {podeEditar && (
            <IconButton rotulo={`Editar ${item.nome}`} tamanho="sm" onClick={onEditar}>
              <Pencil size={14} strokeWidth={1.5} />
            </IconButton>
          )}
        </div>
        <div className="flex min-h-6 flex-wrap gap-2">
          {item.categoria === "BEBIDA" && !item.compativelComLanche && (
            <Badge>Não acompanha lanche</Badge>
          )}
          {!ativo && <Badge>Inativo</Badge>}
        </div>
        {podeEditar && (
          <div className="mt-auto border-t border-tinta/6 pt-3">
            <Switch rotulo="Ativo" marcado={ativo} onChange={alternar} desabilitado={pendente} />
          </div>
        )}
      </div>
    </article>
  );
}

const UNIDADES = (Object.keys(ROTULO_UNIDADE) as UnidadeItem[]).map((u) => ({
  valor: u,
  rotulo: ROTULO_UNIDADE[u].charAt(0).toUpperCase() + ROTULO_UNIDADE[u].slice(1),
}));

/**
 * Cadastro e edicao de item. Itens nunca sao apagados: desativado some dos seletores e
 * continua no historico. A categoria so e escolhida no cadastro.
 */
function FormItem({
  item,
  onFechar,
}: {
  item: ItemCompleto | "novo" | null;
  onFechar: () => void;
}) {
  const router = useRouter();
  const { avisar } = useToast();
  const existente = item && item !== "novo" ? item : null;
  const [categoria, setCategoria] = useState<Categoria>(existente?.categoria ?? "LANCHE");
  const [unidade, setUnidade] = useState<UnidadeItem>(existente?.unidade ?? "UNIDADE");
  const [compativel, setCompativel] = useState(existente?.compativelComLanche ?? true);
  const [erro, setErro] = useState<string | null>(null);
  const [tremer, setTremer] = useState(0);
  const [pendente, iniciar] = useTransition();

  const salvar = (formulario: FormData) => {
    const nome = String(formulario.get("nome") ?? "");
    const custo = lerReais(String(formulario.get("custo") ?? ""));
    if (custo === null) {
      setErro("Informe o custo em reais, por exemplo 2,75.");
      setTremer((n) => n + 1);
      return;
    }
    iniciar(async () => {
      const dados = {
        nome,
        unidade,
        custoReferenciaCentavos: custo,
        compativelComLanche: categoria === "BEBIDA" ? compativel : true,
      };
      const r = existente
        ? await atualizarItemAcao({ id: existente.id, ...dados })
        : await criarItemAcao({ ...dados, categoria });
      if (r.ok) {
        avisar(
          existente ? `${nome.trim()} atualizado.` : (r.mensagem ?? "Item cadastrado."),
          "sucesso",
        );
        setErro(null);
        onFechar();
        router.refresh();
      } else {
        setErro(r.erro);
        setTremer((n) => n + 1);
      }
    });
  };

  return (
    <Modal
      aberto={item !== null}
      onFechar={onFechar}
      titulo={existente ? `Editar ${existente.nome}` : "Novo item"}
      descricao={
        existente
          ? `Categoria: ${ROTULO_CATEGORIA[existente.categoria]}`
          : "O item entra no cardápio, no estoque e nos recebimentos."
      }
    >
      <form action={salvar} className="flex flex-col gap-4">
        <Input
          rotulo="Nome"
          name="nome"
          defaultValue={existente?.nome}
          maxLength={60}
          required
          data-autofocus
        />
        {!existente && (
          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-secondary">Categoria</span>
            <Segmented
              rotulo="Categoria do item"
              valor={categoria}
              onChange={setCategoria}
              opcoes={[
                { valor: "LANCHE", rotulo: "Lanche" },
                { valor: "BEBIDA", rotulo: "Bebida" },
                { valor: "BISCOITO", rotulo: "Biscoito" },
              ]}
            />
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <span className="text-sm text-secondary">Unidade</span>
          <Segmented
            rotulo="Unidade"
            tamanho="sm"
            valor={unidade}
            onChange={setUnidade}
            opcoes={UNIDADES}
          />
        </div>
        <Input
          rotulo="Custo unitário de referência (R$)"
          name="custo"
          inputMode="decimal"
          defaultValue={existente ? centavosParaTexto(existente.custoReferenciaCentavos) : ""}
          placeholder="0,00"
          required
          erro={erro}
          tremer={tremer}
        />
        {categoria === "BEBIDA" && (
          <Switch
            rotulo="Pode acompanhar lanche"
            descricao="Desligado: só em dias de biscoito, como Vitamina e Achocolatado."
            marcado={compativel}
            onChange={setCompativel}
          />
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variante="fantasma" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" variante="primario" carregando={pendente}>
            {existente ? "Salvar" : "Cadastrar"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
