"use client";

import { useMovimento } from "@/lib/use-movimento";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { BotaoPreferenciasCookies } from "@/components/features/CookieBanner";
import { Chrome } from "@/components/features/shell/Chrome";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DUR_FAST, DUR_LOGIN, EASE_IN_OUT, EASE_OUT, fade } from "@/lib/motion";
import { EVENTO_FUNDO, consumirTransicao, marcarTransicao } from "@/lib/transicao";
import { entrar, type EstadoLogin } from "@/server/actions/auth";

const DURACAO_TRANSICAO_MS = 450;

/**
 * Card de login. Erro: o card treme uma vez e mostra a mensagem generica.
 * Sucesso: o card vira o contorno do painel (layoutId "shell"), a barra desce,
 * o dock entra pela esquerda e so entao a rota muda para /painel.
 */
export function LoginCard() {
  const router = useRouter();
  const reduzido = useReducedMotion();
  const t = useMovimento();
  const [estado, acao, pendente] = useActionState<EstadoLogin, FormData>(entrar, null);
  const [tremer, setTremer] = useState(0);
  const [estadoAnterior, setEstadoAnterior] = useState<EstadoLogin>(null);
  const fase = estado?.ok ? "entrando" : "formulario";
  const nome = estado?.ok ? estado.nome : "";

  // Cada resposta de erro do servidor dispara uma nova tremida.
  if (estado !== estadoAnterior) {
    setEstadoAnterior(estado);
    if (estado && !estado.ok) setTremer((n) => n + 1);
  }
  const [vindoDoLogout] = useState(() => consumirTransicao() === "logout");
  const conteudo = useRef<HTMLDivElement>(null);

  // Sessao confirmada pelo servidor: anima a saida e so entao troca de rota.
  useEffect(() => {
    if (!estado?.ok) return;
    marcarTransicao("login");
    window.dispatchEvent(new Event(EVENTO_FUNDO));
    const t = window.setTimeout(() => router.replace("/painel"), DURACAO_TRANSICAO_MS);
    return () => window.clearTimeout(t);
  }, [estado, router]);

  // Tremida unica do card inteiro: 6px, 3 ciclos, 240ms.
  useEffect(() => {
    if (tremer === 0 || reduzido || !conteudo.current?.animate) return;
    conteudo.current.animate(
      [0, -6, 6, -6, 6, -6, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 240, easing: "cubic-bezier(0.77, 0, 0.175, 1)" },
    );
  }, [tremer, reduzido]);

  const erro = estado && !estado.ok ? estado.erro : null;
  const entrada = vindoDoLogout ? 0.3 : DUR_LOGIN;

  return (
    <>
      <AnimatePresence>
        {fase === "entrando" && <Chrome key="chrome" nome={nome} />}
      </AnimatePresence>

      <div className="flex min-h-dvh items-center justify-center px-4 py-12">
        {fase === "formulario" ? (
          <motion.div
            layoutId="shell"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={
              reduzido
                ? fade(true)
                : { duration: entrada, ease: EASE_OUT, delay: vindoDoLogout ? 0 : 0.1 }
            }
            className="glass w-full max-w-[380px] rounded-panel p-8"
          >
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
                <AnimatePresence initial={false}>
                  {erro && (
                    <motion.p
                      key={erro}
                      role="alert"
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={t({ duration: DUR_FAST, ease: EASE_OUT })}
                      className="text-sm text-danger-text"
                    >
                      {erro}
                    </motion.p>
                  )}
                </AnimatePresence>
                <Button
                  type="submit"
                  variante="primario"
                  carregando={pendente}
                  className="mt-2 w-full"
                >
                  Entrar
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
          </motion.div>
        ) : (
          // Contorno do painel: o card se expande ate a area de conteudo do app.
          <motion.div
            layoutId="shell"
            aria-hidden
            animate={{ opacity: 0.35 }}
            transition={t({ duration: DURACAO_TRANSICAO_MS / 1000, ease: EASE_IN_OUT })}
            className="glass fixed top-[84px] right-4 bottom-32 left-4 rounded-panel md:right-8 md:bottom-16 md:left-[112px]"
          />
        )}
      </div>
    </>
  );
}
