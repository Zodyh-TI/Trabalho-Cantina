"use client";

import { Star } from "lucide-react";
import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/Button";
import { LiquidGlass } from "@/components/ui/LiquidGlass";
import { ASPECTOS, ROTULOS_NOTA } from "@/domain/ocorrencias";
import {
  ERRO_PRONTUARIO,
  EXEMPLO_PRONTUARIO,
  PADRAO_PRONTUARIO,
  validarProntuario,
} from "@/domain/prontuario";
import { cn } from "@/lib/cn";
import { EASE_OUT } from "@/lib/motion";
import { enviarAvaliacaoAcao, type EstadoAvaliacao } from "@/server/actions/avaliacao";

const LIMITE_COMENTARIO = 500;

/**
 * Card unico de avaliacao, pensado para celular. Pede o prontuario (uma avaliacao por
 * aluno por dia) e nenhum outro dado pessoal. Comentarios sao sempre texto (React escapa
 * o conteudo).
 */
export function AvaliacaoForm({
  data,
  lanche,
  turmas,
  token,
  padrao = PADRAO_PRONTUARIO,
}: {
  data: string;
  lanche: { entregaId: string; texto: string } | null;
  turmas: string[];
  token: string;
  /** Expressao do prontuario em Configuracoes (a mesma que o servidor confere). */
  padrao?: string;
}) {
  const [estado, enviar, pendente] = useActionState<EstadoAvaliacao, FormData>(
    enviarAvaliacaoAcao,
    { ok: false },
  );
  const [nota, setNota] = useState(0);
  const [aspectos, setAspectos] = useState<string[]>([]);
  const [comentario, setComentario] = useState("");
  const [prontuario, setProntuario] = useState("");
  const [conferir, setConferir] = useState(false);
  const prontuarioValido = validarProntuario(prontuario, padrao) !== null;
  const erroProntuario = conferir && !prontuarioValido ? ERRO_PRONTUARIO : null;
  const enviado = estado.ok;

  return (
    <LiquidGlass variant="regular" className="rounded-panel p-6 sm:p-8">
      <header className="mb-5">
        <h1 className="text-xl">Avalie o lanche</h1>
        <p className="text-sm text-secondary first-letter:uppercase">{data}</p>
      </header>

      {!lanche ? (
        <p className="py-6 text-base text-secondary">Nenhum lanche para avaliar agora.</p>
      ) : enviado ? (
        <Confirmacao />
      ) : (
        <form
          action={enviar}
          className="flex flex-col gap-5"
          noValidate
          onSubmit={(e) => {
            if (!prontuarioValido) {
              e.preventDefault();
              setConferir(true);
            }
          }}
        >
          <p className="text-md font-semibold" data-testid="lanche-avaliado">
            {lanche.texto}
          </p>
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="entregaId" value={lanche.entregaId} />
          <input type="hidden" name="nota" value={nota || ""} />
          {/* Isca para robos: fora da tela e fora da ordem de tabulacao. */}
          <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
            <label>
              Site
              <input type="text" name="site" tabIndex={-1} autoComplete="off" />
            </label>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="prontuario" className="text-sm text-secondary">
              Prontuário
            </label>
            <input
              id="prontuario"
              name="prontuario"
              type="text"
              inputMode="text"
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              maxLength={20}
              required
              placeholder={EXEMPLO_PRONTUARIO}
              value={prontuario}
              onChange={(e) => setProntuario(e.target.value)}
              onBlur={() => prontuario && setConferir(true)}
              aria-invalid={erroProntuario ? true : undefined}
              aria-describedby={erroProntuario ? "prontuario-erro" : undefined}
              className={cn(
                "focus-ring tabular h-11 rounded-[12px] border bg-campo px-3 text-base text-primary uppercase outline-none placeholder:text-tinta/40 placeholder:normal-case",
                erroProntuario ? "border-danger/70" : "border-tinta/10",
              )}
            />
            {erroProntuario && (
              <p id="prontuario-erro" role="alert" className="text-sm text-danger-text">
                {erroProntuario}
              </p>
            )}
          </div>

          <fieldset>
            <legend className="mb-2 text-sm text-secondary">Nota</legend>
            <div
              role="radiogroup"
              aria-label="Nota de 1 a 5"
              className="flex justify-between gap-2"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={nota === n}
                  aria-label={`${n} de 5, ${ROTULOS_NOTA[n - 1]}`}
                  onClick={() => setNota(n)}
                  className="pressable focus-ring flex size-14 cursor-pointer items-center justify-center rounded-pill bg-tinta/6 hover:bg-tinta/12"
                >
                  <Star
                    size={26}
                    strokeWidth={1.5}
                    className={cn(n <= nota ? "fill-accent text-accent" : "text-secondary")}
                    aria-hidden
                  />
                </button>
              ))}
            </div>
            <p className="mt-1.5 flex justify-between text-xs text-secondary" aria-hidden>
              <span>Ruim</span>
              <span>Ótimo</span>
            </p>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm text-secondary">
              O que mais chamou atenção (opcional)
            </legend>
            <div className="flex flex-wrap gap-2">
              {ASPECTOS.map((a) => {
                const ativo = aspectos.includes(a);
                return (
                  <label
                    key={a}
                    className={cn(
                      "pressable focus-ring flex h-10 cursor-pointer items-center rounded-pill border px-4 text-base",
                      ativo
                        ? "border-transparent bg-solido text-sobre-solido"
                        : "border-tinta/12 bg-tinta/4",
                    )}
                  >
                    <input
                      type="checkbox"
                      name="aspectos"
                      value={a}
                      checked={ativo}
                      onChange={() =>
                        setAspectos((x) => (ativo ? x.filter((y) => y !== a) : [...x, a]))
                      }
                      className="sr-only"
                    />
                    {a}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="comentario" className="text-sm text-secondary">
              Comentário (opcional)
            </label>
            <textarea
              id="comentario"
              name="comentario"
              rows={3}
              maxLength={LIMITE_COMENTARIO}
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              className="focus-ring rounded-[12px] border border-tinta/10 bg-campo px-3 py-2 text-base text-primary outline-none"
            />
            <p className="tabular text-right text-xs text-secondary" aria-live="polite">
              {comentario.length}/{LIMITE_COMENTARIO}
            </p>
          </div>

          {turmas.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="turma" className="text-sm text-secondary">
                Turma (opcional)
              </label>
              <select
                id="turma"
                name="turma"
                defaultValue=""
                className="focus-ring h-10 rounded-[12px] border border-tinta/10 bg-campo px-3 text-base text-primary"
              >
                <option value="">Prefiro não informar</option>
                {turmas.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          )}

          {estado.erro && (
            <p
              role="alert"
              className="rounded-[12px] bg-danger/12 px-3 py-2 text-sm text-danger-text"
            >
              {estado.erro}
            </p>
          )}
          <Button type="submit" variante="primario" carregando={pendente} disabled={nota === 0}>
            Enviar avaliação
          </Button>
          <p className="text-center text-xs text-secondary">
            Seu prontuário é usado para permitir uma avaliação por dia e pode ser consultado pela
            coordenação.
          </p>
        </form>
      )}
    </LiquidGlass>
  );
}

/** "Avaliacao enviada. Obrigado." com um check desenhado (curto). */
function Confirmacao() {
  const reduzido = useReducedMotion();
  return (
    <div className="flex flex-col items-center gap-3 py-6 text-center" role="status">
      <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden>
        <circle cx="28" cy="28" r="26" fill="none" stroke="var(--success)" strokeWidth="2" />
        <m.path
          d="M17 29 l7 7 l15 -16"
          fill="none"
          stroke="var(--success)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reduzido ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.3, ease: EASE_OUT, delay: 0.05 }}
        />
      </svg>
      <p className="text-md font-semibold">Avaliação enviada. Obrigado.</p>
    </div>
  );
}
