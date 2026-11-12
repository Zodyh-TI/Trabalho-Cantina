"use client";

import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useRouter } from "next/navigation";
import { Suspense, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { EASE_OUT, fade } from "@/lib/motion";
import { consumirTransicao, marcarTransicao } from "@/lib/transicao";
import { sair } from "@/server/actions/auth";
import { Chrome, type ItemBusca, type Notificacao } from "./Chrome";
import { ProvedorPapel } from "./papel";

export interface AppShellProps {
  usuario: { nome: string; email: string; papel: "ADMIN" | "OPERADOR" };
  notificacoes: Notificacao[];
  itensBusca: ItemBusca[];
  rodape?: React.ReactNode;
  children: React.ReactNode;
}

/** Layout autenticado: chrome fixo; a troca de pagina usa a transicao de fluxo do template. */
export function AppShell({ usuario, notificacoes, itensBusca, rodape, children }: AppShellProps) {
  const router = useRouter();
  const reduzido = useReducedMotion();
  const { avisar } = useToast();
  // Vindo da tela de carregamento do login, o chrome entra mais devagar e em sequencia.
  const [veioDoLogin] = useState(() => consumirTransicao() === "login");
  const [saindo, setSaindo] = useState(false);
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
          entradaLonga={veioDoLogin}
          onSair={aoSair}
        />
      </Suspense>
      {/* A troca de pagina e animada pela View Transition em app/(app)/template.tsx. */}
      <main id="conteudo" className="px-4 pt-[84px] pb-32 md:pr-8 md:pb-16 md:pl-[112px]">
        <div className="mx-auto w-full max-w-[1240px]">
          <ProvedorPapel papel={usuario.papel}>
            <Suspense>{children}</Suspense>
          </ProvedorPapel>
        </div>
        {rodape}
      </main>
    </m.div>
  );
}
