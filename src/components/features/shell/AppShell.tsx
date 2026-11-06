"use client";

import { motion, useReducedMotion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { DUR_BASE, EASE_OUT, fade } from "@/lib/motion";
import { consumirTransicao, marcarTransicao } from "@/lib/transicao";
import { sair } from "@/server/actions/auth";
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
    <motion.div
      animate={saindo ? { opacity: 0, scale: 0.96 } : { opacity: 1, scale: 1 }}
      transition={reduzido ? fade(true) : { duration: 0.3, ease: EASE_OUT }}
      style={{ transformOrigin: "50% 40%" }}
      className="min-h-dvh"
    >
      <Chrome
        nome={usuario.nome}
        email={usuario.email}
        notificacoes={notificacoes}
        itensBusca={itensBusca}
        animarEntrada={!veioDoLogin}
        onSair={aoSair}
      />
      <motion.main
        key={pathname}
        id="conteudo"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduzido ? fade(true) : { duration: DUR_BASE, ease: EASE_OUT }}
        className="px-4 pt-[84px] pb-32 md:pr-8 md:pb-16 md:pl-[112px]"
      >
        <div className="mx-auto w-full max-w-[1240px]">{children}</div>
        {rodape}
      </motion.main>
    </motion.div>
  );
}
