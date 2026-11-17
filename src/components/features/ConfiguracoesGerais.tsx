"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { CabecalhoPainel } from "@/components/ui/GlassPanel";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { salvarAnoLetivoAcao, salvarConfiguracoesAcao } from "@/server/actions/negocio";

export interface DadosAnoLetivo {
  inicio: string;
  fim: string;
  metaDias: number;
}

export interface DadosGerais {
  nomeEscola: string;
  alunosAtendidosPorDia: number;
  diasAvisoValidade: number;
  diasAvisoCritico: number;
  antecedenciaPedidoDias: number;
  janelaMediaDiasLetivos: number;
  coberturaSugestaoDiasLetivos: number;
  turmas: string[];
}

function useEnvio() {
  const router = useRouter();
  const { avisar } = useToast();
  const [erro, setErro] = useState<string | null>(null);
  const [tremer, setTremer] = useState(0);
  const [pendente, iniciar] = useTransition();
  const enviar = (
    acao: () => Promise<{ ok: true; mensagem?: string } | { ok: false; erro: string }>,
  ) =>
    iniciar(async () => {
      const r = await acao();
      if (r.ok) {
        setErro(null);
        avisar(r.mensagem ?? "Salvo.", "sucesso");
        router.refresh();
      } else {
        setErro(r.erro);
        setTremer((n) => n + 1);
      }
    });
  return { erro, tremer, pendente, enviar };
}

const numero = (f: FormData, campo: string) => Number(String(f.get(campo) ?? "").trim());

/** Ano letivo: inicio, fim e meta de dias letivos (padrao 200). So admin. */
export function AnoLetivoForm({ ano }: { ano: DadosAnoLetivo | null }) {
  const { erro, tremer, pendente, enviar } = useEnvio();
  return (
    <section
      aria-labelledby="titulo-ano-letivo"
      className="surface-strong flex flex-col gap-4 rounded-panel p-6"
    >
      <CabecalhoPainel
        id="titulo-ano-letivo"
        titulo="Ano letivo"
        legenda="Dia letivo é segunda a sexta dentro do ano, fora de feriados e recessos. Recessos e reposições são marcados no Calendário."
      />
      <form
        action={(f) =>
          enviar(() =>
            salvarAnoLetivoAcao({
              inicio: String(f.get("inicio") ?? ""),
              fim: String(f.get("fim") ?? ""),
              metaDias: numero(f, "meta"),
            }),
          )
        }
        className="grid grid-cols-1 gap-4 sm:grid-cols-3"
      >
        <Input rotulo="Início" name="inicio" type="date" defaultValue={ano?.inicio} required />
        <Input rotulo="Fim" name="fim" type="date" defaultValue={ano?.fim} required />
        <Input
          rotulo="Meta de dias letivos"
          name="meta"
          type="number"
          min={1}
          max={366}
          defaultValue={ano?.metaDias ?? 200}
          required
          erro={erro}
          tremer={tremer}
        />
        <div className="sm:col-span-3">
          <Button type="submit" variante="primario" carregando={pendente}>
            Salvar ano letivo
          </Button>
        </div>
      </form>
    </section>
  );
}

/** Escola, alunos atendidos, prazos de validade e de pedido, e turmas da avaliacao. So admin. */
export function GeraisForm({ dados }: { dados: DadosGerais }) {
  const { erro, tremer, pendente, enviar } = useEnvio();
  return (
    <section
      aria-labelledby="titulo-gerais"
      className="surface-strong flex flex-col gap-4 rounded-panel p-6 lg:col-span-2"
    >
      <CabecalhoPainel
        id="titulo-gerais"
        titulo="Escola e estoque"
        legenda="Alunos atendidos é a quantidade padrão de cada entrega. Os prazos valem para os avisos do Estoque."
      />
      <form
        action={(f) =>
          enviar(() =>
            salvarConfiguracoesAcao({
              nomeEscola: String(f.get("nomeEscola") ?? ""),
              alunosAtendidosPorDia: numero(f, "alunos"),
              diasAvisoValidade: numero(f, "aviso"),
              diasAvisoCritico: numero(f, "critico"),
              antecedenciaPedidoDias: numero(f, "antecedencia"),
              janelaMediaDiasLetivos: numero(f, "janela"),
              coberturaSugestaoDiasLetivos: numero(f, "cobertura"),
              turmas: String(f.get("turmas") ?? "")
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean),
            }),
          )
        }
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="sm:col-span-2">
          <Input
            rotulo="Nome da escola"
            name="nomeEscola"
            defaultValue={dados.nomeEscola}
            maxLength={120}
            required
          />
        </div>
        <Input
          rotulo="Alunos atendidos por dia"
          name="alunos"
          type="number"
          min={1}
          defaultValue={dados.alunosAtendidosPorDia}
          required
        />
        <Input
          rotulo="Aviso de validade (dias)"
          name="aviso"
          type="number"
          min={1}
          defaultValue={dados.diasAvisoValidade}
          required
        />
        <Input
          rotulo="Aviso crítico (dias)"
          name="critico"
          type="number"
          min={1}
          defaultValue={dados.diasAvisoCritico}
          required
        />
        <Input
          rotulo="Antecedência do pedido (dias)"
          name="antecedencia"
          type="number"
          min={1}
          defaultValue={dados.antecedenciaPedidoDias}
          required
        />
        <Input
          rotulo="Janela da média (dias letivos)"
          name="janela"
          type="number"
          min={5}
          defaultValue={dados.janelaMediaDiasLetivos}
          required
        />
        <Input
          rotulo="Sugestão de pedido cobre (dias letivos)"
          name="cobertura"
          type="number"
          min={5}
          defaultValue={dados.coberturaSugestaoDiasLetivos}
          required
        />
        <div className="sm:col-span-2 lg:col-span-4">
          <Input
            rotulo="Turmas (separadas por vírgula)"
            name="turmas"
            defaultValue={dados.turmas.join(", ")}
            dica="Aparecem como opção na avaliação dos alunos."
            erro={erro}
            tremer={tremer}
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-4">
          <Button type="submit" variante="primario" carregando={pendente}>
            Salvar configurações
          </Button>
        </div>
      </form>
    </section>
  );
}

/** Link e QR code da avaliacao publica dos alunos (so admin). */
export function AvaliacaoQr({ link }: { link: string }) {
  return (
    <section
      aria-labelledby="titulo-avaliacao"
      className="surface-strong flex flex-col gap-4 rounded-panel p-6"
    >
      <CabecalhoPainel
        id="titulo-avaliacao"
        titulo="Avaliação dos alunos"
        legenda="Página pública com prontuário, uma avaliação por aluno por dia. Imprima o QR code e deixe no refeitório."
      />
      <p
        className="tabular rounded-[12px] bg-tinta/6 px-3 py-2 text-base break-all"
        data-testid="link-avaliacao"
      >
        {link}
      </p>
      <a
        href="/api/qrcode-avaliacao"
        download
        className="pressable focus-ring glass glass-interativo inline-flex h-10 w-max items-center rounded-pill px-4 text-base font-medium text-primary"
      >
        Baixar QR code (PNG)
      </a>
    </section>
  );
}
