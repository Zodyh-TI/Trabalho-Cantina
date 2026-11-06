"use client";

import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { DUR_BASE, EASE_OUT, fade } from "@/lib/motion";
import { consumirTransicao, marcarTransicao } from "@/lib/transicao";
import { sair } from "@/server/actions/auth";
import Link from "next/link";
import { BotaoPreferenciasCookies } from "@/components/features/CookieBanner";
import { Chrome, type ItemBusca, type Notificacao } from "./Chrome";

export interface AppShellProps {
  usuario: { nome: string; email: string };
  notificacoes: Notificacao[];
  itensBusca: ItemBusca[];
  rodape?: React.ReactNode;
  children: React.ReactNode;
}

/** Layout autenticado: chrome fixo, conteudo com troca de pagina em fade + y 8. */
export function AppShell({ usuario, notificacoes, itensBusca, rodape, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const reduzido = useReducedMotion();
  const { avisar } = useToast();
  // Vindo do login, o chrome ja esta na tela: nao reanima.
  const [veioDoLogin] = useState(() => consumirTransicao() === "login");
  const [saindo, setSaindo] = useState(false);
  // Na primeira carga o conteudo ja vem visivel do servidor (bom para LCP);
  // a troca de pagina anima so nas navegacoes seguintes.
  const [navegou, setNavegou] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setNavegou(true), 0);
    return () => window.clearTimeout(t);
  }, []);

  const aoSair = async () => {
    if (saindo) return;
    setSaindo(true);
    // A animacao de saida (300ms) e a confirmacao do servidor correm juntas.
    const [resultado] = await Promise.all([
      sair().catch(() => ({ ok: false })),
      new Promise((r) => setTimeout(r, 300)),
    ]);
    if (!resultado.ok) {
      setSaindo(false);
      avisar("Não foi possível sair. Tente de novo.", "erro");
      return;
    }
    marcarTransicao("logout");
    router.replace("/login");
    router.refresh();
  };

  return (
    <m.div
      animate={saindo ? { opacity: 0, scale: 0.96 } : { opacity: 1, scale: 1 }}
      transition={reduzido ? fade(true) : { duration: 0.3, ease: EASE_OUT }}
      style={{ transformOrigin: "50% 40%" }}
      className="min-h-dvh"
    >
      {/* Fronteiras de Suspense deixam a hidratacao em partes menores (menos bloqueio). */}
      <Suspense>
        <Chrome
          nome={usuario.nome}
          email={usuario.email}
          notificacoes={notificacoes}
          itensBusca={itensBusca}
          animarEntrada={!veioDoLogin}
          onSair={aoSair}
        />
      </Suspense>
      <m.main
        key={pathname}
        id="conteudo"
        initial={navegou ? { opacity: 0, y: 8 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={reduzido ? fade(true) : { duration: DUR_BASE, ease: EASE_OUT }}
        className="px-4 pt-[84px] pb-32 md:pr-8 md:pb-16 md:pl-[112px]"
      >
        <div className="mx-auto w-full max-w-[1240px]">
          <Suspense>{children}</Suspense>
        </div>
        {rodape}
        <footer className="mx-auto mt-12 flex w-full max-w-[1240px] flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/8 pt-4">
          <span className="text-sm text-secondary">Lanche Escolar</span>
          <BotaoPreferenciasCookies />
          <Link
            href="/cookies"
            className="focus-ring rounded text-sm text-secondary underline-offset-2 hover:text-primary hover:underline"
          >
            Política de cookies
          </Link>
        </footer>
      </m.main>
    </m.div>
  );
}
