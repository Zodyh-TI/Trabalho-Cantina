"use client";

import { FileUp, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { CabecalhoPainel } from "@/components/ui/GlassPanel";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { EXEMPLO_PRONTUARIO } from "@/domain/prontuario";
import {
  importarProntuariosAcao,
  limparProntuariosAcao,
  salvarPadraoProntuarioAcao,
} from "@/server/actions/negocio";

type Resposta = { ok: true; mensagem: string } | { ok: false; erro: string };

/**
 * Prontuario da avaliacao (so admin): expressao do formato aceito e lista importada de
 * prontuarios autorizados. Sem lista, qualquer prontuario valido pode avaliar.
 */
export function ProntuariosConfig({ padrao, total }: { padrao: string; total: number }) {
  const router = useRouter();
  const { avisar } = useToast();
  const [valor, setValor] = useState(padrao);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const arquivo = useRef<HTMLInputElement>(null);

  const executar = (acao: () => Promise<Resposta | { ok: false; erro: string }>) =>
    iniciar(async () => {
      const r = await acao();
      if (r.ok) {
        setErro(null);
        avisar("mensagem" in r ? r.mensagem : "Salvo.", "sucesso");
        if (arquivo.current) arquivo.current.value = "";
        router.refresh();
      } else {
        setErro(r.erro);
      }
    });

  return (
    <section
      aria-labelledby="titulo-prontuarios"
      className="surface-strong flex flex-col gap-4 rounded-panel p-6"
    >
      <CabecalhoPainel
        id="titulo-prontuarios"
        titulo="Prontuários da avaliação"
        legenda={`Cada prontuário avalia uma vez por dia. Formato padrão do IFSP: ${EXEMPLO_PRONTUARIO}.`}
      />
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          executar(() => salvarPadraoProntuarioAcao({ padrao: valor }));
        }}
      >
        <Input
          rotulo="Expressão do formato"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          maxLength={200}
          spellCheck={false}
          autoComplete="off"
          className="min-w-64 flex-1"
          dica="Expressão regular aplicada ao prontuário em maiúsculas, sem espaços nem hífens."
        />
        <Button type="submit" carregando={pendente} disabled={valor === padrao}>
          Salvar formato
        </Button>
      </form>

      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const dados = new FormData(e.currentTarget);
          executar(() => importarProntuariosAcao(dados));
        }}
      >
        <p className="text-base" data-testid="total-prontuarios">
          {total > 0
            ? `${total.toLocaleString("pt-BR")} ${total === 1 ? "prontuário autorizado" : "prontuários autorizados"}. Só eles podem avaliar.`
            : "Nenhuma lista importada. Qualquer prontuário em formato válido pode avaliar."}
        </p>
        <label className="flex flex-col gap-1.5 text-sm text-secondary">
          Lista de prontuários (CSV com uma coluna)
          <input
            ref={arquivo}
            type="file"
            name="arquivo"
            accept=".csv,text/csv,text/plain"
            className="focus-ring rounded-[12px] border border-line bg-campo px-3 py-2 text-base text-primary file:mr-3 file:rounded-pill file:border-0 file:bg-tinta/10 file:px-3 file:py-1 file:text-primary"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            variante="primario"
            icone={<FileUp size={16} strokeWidth={1.5} />}
            carregando={pendente}
          >
            Importar lista
          </Button>
          {total > 0 && (
            <Button
              type="button"
              variante="fantasma"
              icone={<Trash2 size={16} strokeWidth={1.5} />}
              onClick={() => executar(() => limparProntuariosAcao())}
              disabled={pendente}
            >
              Remover lista
            </Button>
          )}
        </div>
        <p className="text-xs text-secondary">
          A importação substitui a lista anterior. Só o código de verificação de cada prontuário é
          guardado, nunca o prontuário em texto.
        </p>
      </form>
      {erro && (
        <p role="alert" className="rounded-[12px] bg-danger/12 px-3 py-2 text-sm text-danger-text">
          {erro}
        </p>
      )}
    </section>
  );
}
