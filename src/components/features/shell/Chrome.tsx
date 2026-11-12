"use client";

import { useMovimento } from "@/lib/use-movimento";
import { Bell, LogOut, Search, Settings } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/Basicos";
import { IconButton } from "@/components/ui/Button";
import { Dock } from "@/components/ui/Dock";
import { TopNav } from "@/components/ui/TopNav";
import { SECOES, secaoAtiva, tiposDeTransicao } from "@/components/ui/navegacao";
import { marcarDestino } from "@/components/ui/use-destino";
import { cn } from "@/lib/cn";
import { DUR_FAST, EASE_OUT } from "@/lib/motion";
import { BotaoTema } from "./BotaoTema";

export interface Notificacao {
  id: string;
  texto: string;
  href: string;
}

export interface ItemBusca {
  id: string;
  nome: string;
  categoria: string;
}

export interface ChromeProps {
  nome: string;
  email?: string;
  notificacoes?: Notificacao[];
  itensBusca?: ItemBusca[];
  /** false para nao animar a entrada. */
  animarEntrada?: boolean;
  /** Vindo do login: entrada mais longa, barra e dock em sequencia. */
  entradaLonga?: boolean;
  onSair?: () => void;
}

/** Barra superior (pilula central, botoes redondos, avatar) e dock lateral. */
export function Chrome({
  nome,
  email,
  notificacoes = [],
  itensBusca = [],
  animarEntrada = true,
  entradaLonga = false,
  onSair,
}: ChromeProps) {
  const pathname = usePathname();
  const t = useMovimento();
  const titulo = secaoAtiva(pathname)?.rotulo ?? "";
  const [busca, setBusca] = useState(false);

  useEffect(() => {
    const atalho = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setBusca(true);
      }
    };
    window.addEventListener("keydown", atalho);
    return () => window.removeEventListener("keydown", atalho);
  }, []);

  return (
    <>
      <m.header
        initial={animarEntrada ? { opacity: 0, y: entradaLonga ? -20 : -12 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={t({ duration: entradaLonga ? 0.7 : 0.3, ease: EASE_OUT })}
        className="fixed inset-x-0 top-0 z-30 flex h-[72px] items-center justify-between gap-4 px-4 md:px-6"
      >
        <div className="flex min-w-0 items-center gap-3 lg:w-48">
          <span className="truncate text-lg font-semibold md:hidden">{titulo}</span>
          <span className="display hidden text-base text-secondary lg:inline">Lanche Escolar</span>
        </div>

        <TopNav className="hidden md:block" />

        <div className="flex items-center justify-end gap-2 lg:w-48">
          <div className="hidden md:block">
            <IconButton rotulo="Buscar (Ctrl+K)" onClick={() => setBusca(true)}>
              <Search size={16} strokeWidth={1.5} />
            </IconButton>
          </div>
          <div className="hidden md:block">
            <Notificacoes itens={notificacoes} />
          </div>
          <BotaoTema />
          <MenuConta nome={nome} email={email} onSair={onSair} />
        </div>
      </m.header>

      <Dock animarEntrada={animarEntrada} entradaLonga={entradaLonga} />

      {busca && <Busca itens={itensBusca} onFechar={() => setBusca(false)} />}
    </>
  );
}

/** Popover ancorado no gatilho: cresce a partir do canto do botao que o abriu. */
function usePopover() {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);
  return { aberto, setAberto, raiz };
}

const animacaoPopover = (t: ReturnType<typeof useMovimento>) => ({
  initial: { opacity: 0, scale: 0.96 },
  animate: { opacity: 1, scale: 1, transition: t({ duration: 0.18, ease: EASE_OUT }) },
  exit: { opacity: 0, scale: 0.96, transition: t({ duration: DUR_FAST, ease: EASE_OUT }) },
  style: { transformOrigin: "top right" },
});

function Notificacoes({ itens }: { itens: Notificacao[] }) {
  const t = useMovimento();
  const { aberto, setAberto, raiz } = usePopover();
  return (
    <div ref={raiz} className="relative">
      <IconButton
        rotulo={itens.length ? `Notificações (${itens.length})` : "Notificações"}
        aria-expanded={aberto}
        aria-haspopup="true"
        onClick={() => setAberto((v) => !v)}
        className="relative"
      >
        <Bell size={16} strokeWidth={1.5} />
        {itens.length > 0 && (
          <span aria-hidden className="absolute top-2 right-2.5 size-1.5 rounded-pill bg-danger" />
        )}
      </IconButton>
      <AnimatePresence>
        {aberto && (
          <m.div
            {...animacaoPopover(t)}
            className="absolute top-[calc(100%+8px)] right-0 w-80 rounded-card border border-line bg-menu p-2 shadow-panel"
          >
            <p className="px-2 pt-1 pb-2 text-sm text-secondary">Notificações</p>
            {itens.length === 0 ? (
              <p className="px-2 pb-2 text-base text-primary">Nada pendente.</p>
            ) : (
              <ul className="flex flex-col">
                {itens.map((n) => (
                  <li key={n.id}>
                    <Link
                      href={n.href}
                      onClick={() => setAberto(false)}
                      className="focus-ring block rounded-[10px] px-2 py-2 text-base text-primary hover:bg-tinta/8"
                    >
                      {n.texto}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MenuConta({ nome, email, onSair }: { nome: string; email?: string; onSair?: () => void }) {
  const t = useMovimento();
  const { aberto, setAberto, raiz } = usePopover();
  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        aria-label={`Conta de ${nome}`}
        aria-expanded={aberto}
        aria-haspopup="menu"
        onClick={() => setAberto((v) => !v)}
        className="pressable focus-ring cursor-pointer rounded-pill"
      >
        <Avatar nome={nome} />
      </button>
      <AnimatePresence>
        {aberto && (
          <m.div
            {...animacaoPopover(t)}
            role="menu"
            aria-label="Conta"
            className="absolute top-[calc(100%+8px)] right-0 w-64 rounded-card border border-line bg-menu p-1.5 shadow-panel"
          >
            <div className="px-2.5 pt-1.5 pb-2">
              <p className="truncate text-base text-primary">{nome}</p>
              {email && <p className="truncate text-sm text-secondary">{email}</p>}
            </div>
            <div className="my-1 h-px bg-tinta/8" />
            <Link
              role="menuitem"
              href="/configuracoes"
              onClick={() => setAberto(false)}
              className="focus-ring flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-base text-primary hover:bg-tinta/8"
            >
              <Settings size={16} strokeWidth={1.5} className="text-secondary" />
              Configurações
            </Link>
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                setAberto(false);
                onSair?.();
              }}
              className="focus-ring flex w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-base text-primary hover:bg-tinta/8"
            >
              <LogOut size={16} strokeWidth={1.5} className="text-secondary" />
              Sair
            </button>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const NOME_CATEGORIA: Record<string, string> = {
  LANCHE: "Lanche",
  BEBIDA: "Bebida",
  BISCOITO: "Biscoito",
};

/** Busca de secoes e itens. Acao frequente: abre e fecha sem animacao. */
function Busca({ itens, onFechar }: { itens: ItemBusca[]; onFechar: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const [termo, setTermo] = useState("");
  const [ativo, setAtivo] = useState(0);
  const normal = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const t = normal(termo.trim());

  const resultados = [
    ...SECOES.filter((s) => normal(s.rotulo).includes(t)).map((s) => ({
      chave: s.href,
      rotulo: s.rotulo,
      detalhe: "Seção",
      href: s.href,
    })),
    ...itens
      .filter((i) => t && normal(i.nome).includes(t))
      .map((i) => ({
        chave: i.id,
        rotulo: i.nome,
        detalhe: NOME_CATEGORIA[i.categoria] ?? i.categoria,
        href: `/itens?categoria=${i.categoria}`,
      })),
  ].slice(0, 8);

  const ir = (href: string) => {
    onFechar();
    marcarDestino(href.split("?")[0]);
    router.push(href, { transitionTypes: tiposDeTransicao(pathname, href) });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[14vh]">
      <div aria-hidden className="absolute inset-0 bg-veu" onClick={onFechar} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Buscar"
        className="relative w-full max-w-lg overflow-hidden rounded-panel border border-line bg-menu shadow-panel"
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={16} strokeWidth={1.5} className="text-secondary" aria-hidden />
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls="busca-resultados"
            aria-activedescendant={resultados[ativo] ? `busca-${ativo}` : undefined}
            aria-label="Buscar seção ou item"
            placeholder="Buscar seção ou item"
            value={termo}
            onChange={(e) => {
              setTermo(e.target.value);
              setAtivo(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onFechar();
              else if (e.key === "ArrowDown") {
                e.preventDefault();
                setAtivo((i) => Math.min(resultados.length - 1, i + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setAtivo((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter" && resultados[ativo]) {
                ir(resultados[ativo].href);
              }
            }}
            className="h-14 flex-1 bg-transparent text-md text-primary outline-none placeholder:text-tinta/45"
          />
        </div>
        <ul id="busca-resultados" role="listbox" aria-label="Resultados" className="p-1.5">
          {resultados.length === 0 ? (
            <li className="px-3 py-3 text-base text-secondary">Nenhum resultado.</li>
          ) : (
            resultados.map((r, i) => (
              <li
                key={r.chave}
                id={`busca-${i}`}
                role="option"
                aria-selected={i === ativo}
                onPointerEnter={() => setAtivo(i)}
                onClick={() => ir(r.href)}
                className={cn(
                  "flex cursor-pointer items-center justify-between rounded-[10px] px-3 py-2.5",
                  i === ativo && "bg-tinta/8",
                )}
              >
                <span className="text-base text-primary">{r.rotulo}</span>
                <span className="text-sm text-secondary">{r.detalhe}</span>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
