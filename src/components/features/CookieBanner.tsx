"use client";

import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Switch } from "@/components/ui/Switch";
import {
  EVENTO_ABRIR_PREFERENCIAS,
  gravarConsentimento,
  lerConsentimento,
  type Consentimento,
} from "@/lib/cookies";
import { EASE_OUT } from "@/lib/motion";
import { useMovimento } from "@/lib/use-movimento";
import { LiquidGlass } from "@/components/ui/LiquidGlass";

/**
 * Banner da primeira visita com tres botoes de mesmo peso. Recusar e tao facil
 * quanto aceitar; nenhuma caixa opcional vem marcada.
 */
export function CookieBanner({ escolhido = false }: { escolhido?: boolean }) {
  const t = useMovimento();
  const [visivel, setVisivel] = useState(false);
  const [preferencias, setPreferencias] = useState(false);

  useEffect(() => {
    // Aparece 600ms depois da pagina pronta, se nao houver escolha da versao atual.
    const timer = escolhido
      ? undefined
      : window.setTimeout(() => setVisivel(lerConsentimento() === null), 600);
    const abrir = () => setPreferencias(true);
    window.addEventListener(EVENTO_ABRIR_PREFERENCIAS, abrir);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(EVENTO_ABRIR_PREFERENCIAS, abrir);
    };
  }, [escolhido]);

  const escolher = (categorias: Consentimento["categorias"]) => {
    gravarConsentimento(categorias);
    setVisivel(false);
    setPreferencias(false);
  };

  return (
    <>
      <AnimatePresence>
        {visivel && !preferencias && (
          <m.section
            role="region"
            aria-label="Aviso de cookies"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16, transition: t({ duration: 0.15 }) }}
            transition={t({ duration: 0.25, ease: EASE_OUT })}
            className="fixed inset-x-4 bottom-24 z-40 mx-auto max-w-2xl md:bottom-6"
          >
            <LiquidGlass variant="regular" className="rounded-panel p-5">
              <h2 className="text-md">Cookies</h2>
              <p className="mt-1 text-base text-secondary">
                Usamos cookies necessários para manter a sessão. Cookies opcionais, como lembrar a
                visão do painel, só com a sua permissão.{" "}
                <Link
                  href="/cookies"
                  className="focus-ring rounded text-primary underline underline-offset-2"
                >
                  Política de cookies
                </Link>
              </p>
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <Button onClick={() => escolher({ funcional: true, analitico: true })}>
                  Aceitar todos
                </Button>
                <Button onClick={() => escolher({ funcional: false, analitico: false })}>
                  Recusar opcionais
                </Button>
                <Button onClick={() => setPreferencias(true)}>Personalizar</Button>
              </div>
            </LiquidGlass>
          </m.section>
        )}
      </AnimatePresence>

      <PreferenciasCookies
        aberto={preferencias}
        onFechar={() => setPreferencias(false)}
        onSalvar={escolher}
      />
    </>
  );
}

function PreferenciasCookies({
  aberto,
  onFechar,
  onSalvar,
}: {
  aberto: boolean;
  onFechar: () => void;
  onSalvar: (categorias: Consentimento["categorias"]) => void;
}) {
  const [funcional, setFuncional] = useState(false);
  const [analitico, setAnalitico] = useState(false);
  const [aberturaAnterior, setAberturaAnterior] = useState(aberto);

  // Ao abrir, parte da escolha atual; sem escolha, tudo opcional desmarcado.
  if (aberto !== aberturaAnterior) {
    setAberturaAnterior(aberto);
    if (aberto) {
      const atual = lerConsentimento();
      setFuncional(atual?.categorias.funcional ?? false);
      setAnalitico(atual?.categorias.analitico ?? false);
    }
  }

  return (
    <Modal
      aberto={aberto}
      onFechar={onFechar}
      titulo="Preferências de cookies"
      descricao="Você pode mudar esta escolha a qualquer momento."
      rodape={
        <Button variante="primario" onClick={() => onSalvar({ funcional, analitico })}>
          Salvar preferências
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <Switch
          rotulo="Necessários"
          descricao="Sessão, proteção contra requisições forjadas e esta escolha. Sempre ativos."
          marcado
          desabilitado
          onChange={() => undefined}
        />
        <Switch
          rotulo="Funcionais"
          descricao="Lembrar a visão Semana/Mês do painel e a última aba de itens."
          marcado={funcional}
          onChange={setFuncional}
        />
        <Switch
          rotulo="Analíticos"
          descricao="Métricas de uso. Hoje o sistema não coleta nenhuma."
          marcado={analitico}
          onChange={setAnalitico}
        />
      </div>
    </Modal>
  );
}

/** Botao que reabre as preferencias (rodape, Configuracoes, pagina de cookies). */
export function BotaoPreferenciasCookies({ variante = "link" }: { variante?: "link" | "botao" }) {
  const abrir = () => window.dispatchEvent(new Event(EVENTO_ABRIR_PREFERENCIAS));
  return variante === "botao" ? (
    <Button onClick={abrir}>Preferências de cookies</Button>
  ) : (
    <button
      type="button"
      onClick={abrir}
      className="focus-ring cursor-pointer rounded text-sm text-secondary underline-offset-2 hover:text-primary hover:underline"
    >
      Preferências de cookies
    </button>
  );
}
