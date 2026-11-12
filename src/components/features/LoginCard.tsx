"use client";

import { useMovimento } from "@/lib/use-movimento";
import { UtensilsCrossed } from "lucide-react";
import { AnimatePresence, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ViewTransition, useActionState, useEffect, useRef, useState } from "react";
import { BotaoPreferenciasCookies } from "@/components/features/CookieBanner";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { cn } from "@/lib/cn";
import { DUR_FAST, DUR_SPLASH, EASE_OUT } from "@/lib/motion";
import { consumirTransicao, marcarTransicao } from "@/lib/transicao";
import { entrar, type EstadoLogin } from "@/server/actions/auth";
import { LiquidGlass } from "@/components/ui/LiquidGlass";

/** Saida do card antes da tela de carregamento (ms). */
const SAIDA_CARD_MS = 260;

/**
 * Card de login. Erro: o card treme uma vez e mostra a mensagem generica.
 * Bloqueio por tentativas: contagem regressiva ate liberar, com o botao desligado.
 * Sucesso (sessao confirmada pelo servidor): o card sai, entra uma tela de
 * carregamento curta enquanto o painel e pre-carregado, e so entao a rota muda.
 */
export function LoginCard() {
  const router = useRouter();
  const reduzido = useReducedMotion();
  const t = useMovimento();
  const [estado, acao, pendente] = useActionState<EstadoLogin, FormData>(entrar, null);
  const [tremer, setTremer] = useState(0);
  const [estadoAnterior, setEstadoAnterior] = useState<EstadoLogin>(null);
  const entrando = estado?.ok === true;

  // Cada resposta de erro do servidor dispara uma nova tremida.
  if (estado !== estadoAnterior) {
    setEstadoAnterior(estado);
    if (estado && !estado.ok) setTremer((n) => n + 1);
  }
  const [vindoDoLogout] = useState(() => consumirTransicao() === "logout");
  const conteudo = useRef<HTMLDivElement>(null);

  const bloqueadoAte = estado && !estado.ok ? (estado.bloqueadoAte ?? null) : null;
  const restante = useContagem(bloqueadoAte);
  const bloqueado = restante > 0;

  // Sessao confirmada: pre-carrega o painel durante a tela de carregamento e troca de rota.
  useEffect(() => {
    if (!entrando) return;
    router.prefetch("/painel");
    const espera = SAIDA_CARD_MS + DUR_SPLASH * 1000;
    const timer = window.setTimeout(() => {
      marcarTransicao("login");
      router.replace("/painel", { transitionTypes: ["entrada-app"] });
    }, espera);
    return () => window.clearTimeout(timer);
  }, [entrando, router]);

  // Tremida unica do card inteiro: 6px, 3 ciclos, 240ms.
  useEffect(() => {
    if (tremer === 0 || reduzido || !conteudo.current?.animate) return;
    conteudo.current.animate(
      [0, -6, 6, -6, 6, -6, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 240, easing: "cubic-bezier(0.77, 0, 0.175, 1)" },
    );
  }, [tremer, reduzido]);

  const erro = estado && !estado.ok ? estado.erro : null;
  // Leitores de tela ouvem a frase uma vez; so a contagem visivel muda a cada segundo.
  const mensagem = bloqueado ? (
    <>
      Muitas tentativas. Tente novamente em <span aria-hidden>{formatarTempo(restante)}</span>
      <span className="sr-only">alguns minutos</span>.
    </>
  ) : bloqueadoAte ? null : (
    erro
  );

  return (
    <ViewTransition exit={{ "entrada-app": "splash-sai", default: "none" }} default="none">
      <div className="flex min-h-dvh items-center justify-center px-4 py-12">
        <AnimatePresence mode="wait" initial={false}>
          {!entrando ? (
            <m.div
              key="card"
              exit={{ opacity: 0, scale: 0.96, filter: "blur(4px)" }}
              transition={t({ duration: SAIDA_CARD_MS / 1000, ease: EASE_OUT })}
              // Entrada por CSS: comeca no primeiro quadro, sem esperar a hidratacao (melhor LCP).
              className={cn(
                "w-full max-w-[380px]",
                vindoDoLogout ? "entrada-login-rapida" : "entrada-login",
              )}
            >
              <LiquidGlass variant="regular" className="rounded-panel p-8">
                <div ref={conteudo}>
                  <div className="mb-8">
                    <p className="text-sm text-secondary">Lanche Escolar</p>
                    <h1 className="mt-1 text-xl">Entrar</h1>
                  </div>
                  <form action={acao} className="flex flex-col gap-4" noValidate>
                    <Input
                      rotulo="E-mail"
                      name="email"
                      type="email"
                      autoComplete="username"
                      inputMode="email"
                      required
                      readOnly={pendente}
                      aria-invalid={erro ? true : undefined}
                    />
                    <Input
                      rotulo="Senha"
                      name="senha"
                      type="password"
                      autoComplete="current-password"
                      required
                      readOnly={pendente}
                      aria-invalid={erro ? true : undefined}
                    />
                    <AnimatePresence initial={false} mode="wait">
                      {mensagem && (
                        <m.p
                          key={bloqueado ? "bloqueio" : String(mensagem)}
                          role="alert"
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          transition={t({ duration: DUR_FAST, ease: EASE_OUT })}
                          className="text-sm text-danger-text tabular"
                        >
                          {mensagem}
                        </m.p>
                      )}
                    </AnimatePresence>
                    <Button
                      type="submit"
                      variante="primario"
                      carregando={pendente}
                      disabled={bloqueado}
                      className="mt-2 w-full"
                    >
                      {bloqueado ? (
                        <span className="tabular">Aguarde {formatarTempo(restante)}</span>
                      ) : (
                        "Entrar"
                      )}
                    </Button>
                  </form>
                  <p className="mt-6 text-xs text-secondary">
                    Acesso restrito à equipe da escola.{" "}
                    <Link
                      href="/cookies"
                      className="focus-ring rounded underline underline-offset-2 hover:text-primary"
                    >
                      Política de cookies
                    </Link>
                  </p>
                  <div className="mt-2">
                    <BotaoPreferenciasCookies />
                  </div>
                </div>
              </LiquidGlass>
            </m.div>
          ) : (
            <TelaCarregamento key="carregando" />
          )}
        </AnimatePresence>
      </div>
    </ViewTransition>
  );
}

/** Tela de carregamento curta entre o login e o painel. */
function TelaCarregamento() {
  const t = useMovimento();
  return (
    <m.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 0, scale: 0.96, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={t({ duration: 0.4, ease: EASE_OUT })}
      className="flex flex-col items-center gap-5"
    >
      <span className="glass glass-tint-claro flex size-16 items-center justify-center rounded-pill text-sobre-solido">
        <UtensilsCrossed size={24} strokeWidth={1.5} aria-hidden />
      </span>
      <div className="text-center">
        <p className="display text-lg">Lanche Escolar</p>
        <p className="mt-1 text-sm text-secondary">Preparando o painel</p>
      </div>
      <div
        aria-hidden
        className="h-1 w-44 overflow-hidden rounded-pill bg-tinta/12 shadow-[inset_0_1px_0_rgba(0,0,0,0.2)]"
      >
        <div
          className="barra-carregamento h-full rounded-pill bg-accent"
          style={{ animationDuration: `${DUR_SPLASH * 1000}ms` }}
        />
      </div>
    </m.div>
  );
}

/** Segundos que faltam ate `ate` (timestamp em ms), atualizado a cada segundo. */
function useContagem(ate: number | null): number {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (!ate) return;
    const tick = () => setAgora(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [ate]);
  return ate ? Math.max(0, Math.ceil((ate - agora) / 1000)) : 0;
}

function formatarTempo(segundos: number): string {
  const min = Math.floor(segundos / 60);
  const seg = segundos % 60;
  return `${min}:${String(seg).padStart(2, "0")}`;
}
