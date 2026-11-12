"use client";

import { useMovimento } from "@/lib/use-movimento";
import { Pencil } from "lucide-react";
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
import type { Categoria, ItemCardapio } from "@/domain/menu-rules";
import { cn } from "@/lib/cn";
import { gravarPreferencia } from "@/lib/cookies";
import { DUR_BASE, EASE_OUT } from "@/lib/motion";
import { atualizarItemAcao } from "@/server/actions/negocio";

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
}: {
  itens: Required<ItemCardapio>[];
  filtroInicial: Filtro;
}) {
  const [filtro, setFiltro] = useState<Filtro>(filtroInicial);
  const t = useMovimento();
  const [editando, setEditando] = useState<Required<ItemCardapio> | null>(null);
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
        }
      />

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
                <CardItem item={item} onEditar={() => setEditando(item)} />
              </m.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      <EditarNome item={editando} onFechar={() => setEditando(null)} />
    </>
  );
}

function CardItem({ item, onEditar }: { item: Required<ItemCardapio>; onEditar: () => void }) {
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
            <p className="text-sm text-secondary">{ROTULO_CATEGORIA[item.categoria]}</p>
          </div>
          <IconButton rotulo={`Editar nome de ${item.nome}`} tamanho="sm" onClick={onEditar}>
            <Pencil size={14} strokeWidth={1.5} />
          </IconButton>
        </div>
        <div className="flex min-h-6 flex-wrap gap-2">
          {item.categoria === "BEBIDA" && !item.compativelComLanche && (
            <Badge>Não acompanha lanche</Badge>
          )}
          {!ativo && <Badge>Inativo</Badge>}
        </div>
        <div className="mt-auto border-t border-tinta/6 pt-3">
          <Switch rotulo="Ativo" marcado={ativo} onChange={alternar} desabilitado={pendente} />
        </div>
      </div>
    </article>
  );
}

function EditarNome({
  item,
  onFechar,
}: {
  item: Required<ItemCardapio> | null;
  onFechar: () => void;
}) {
  const router = useRouter();
  const { avisar } = useToast();
  const [erro, setErro] = useState<string | null>(null);
  const [tremer, setTremer] = useState(0);
  const [pendente, iniciar] = useTransition();

  const salvar = (formulario: FormData) => {
    if (!item) return;
    const nome = String(formulario.get("nome") ?? "");
    iniciar(async () => {
      const r = await atualizarItemAcao({ id: item.id, nome });
      if (r.ok) {
        avisar("Nome atualizado.", "sucesso");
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
      onFechar={() => {
        setErro(null);
        onFechar();
      }}
      titulo="Editar nome"
      descricao={item ? `Categoria: ${ROTULO_CATEGORIA[item.categoria]}` : undefined}
    >
      {item && (
        <form action={salvar} className="flex flex-col gap-4">
          <Input
            rotulo="Nome"
            name="nome"
            defaultValue={item.nome}
            maxLength={60}
            required
            erro={erro}
            tremer={tremer}
            data-autofocus
          />
          <div className="flex justify-end gap-2">
            <Button variante="fantasma" onClick={onFechar}>
              Cancelar
            </Button>
            <Button type="submit" variante="primario" carregando={pendente}>
              Salvar
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
