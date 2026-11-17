"use client";

import { FileDown, MessageSquarePlus, Star } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Badge } from "@/components/ui/Basicos";
import { Button } from "@/components/ui/Button";
import { CabecalhoPagina } from "@/components/ui/CabecalhoPagina";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Segmented } from "@/components/ui/Segmented";
import { Seletor } from "@/components/ui/Seletor";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { formatarData, formatarDiaMes, type DataISO } from "@/domain/datas";
import { formatarNumero } from "@/domain/estoque";
import {
  GRAVIDADES,
  STATUS_OCORRENCIA,
  TIPOS_OCORRENCIA,
  type Gravidade,
  type TipoOcorrencia,
} from "@/domain/ocorrencias";
import { cn } from "@/lib/cn";
import { useChaveDeAbertura } from "@/lib/use-ao-abrir";
import {
  alterarStatusOcorrenciaAcao,
  descartarLoteAcao,
  ocultarAvaliacaoAcao,
  previaOcorrenciaAcao,
  registrarOcorrenciaAcao,
} from "@/server/actions/negocio";
import type { FiltroOcorrencias, OcorrenciaLista } from "@/server/ocorrencias-service";

const TOM_GRAVIDADE = { BAIXA: "neutro", MEDIA: "destaque", ALTA: "perigo" } as const;
const TOM_STATUS = { ABERTA: "perigo", EM_ANALISE: "destaque", RESOLVIDA: "sucesso" } as const;

export function Ocorrencias({
  hoje,
  admin,
  filtro,
  lista,
  resumo,
  itens,
}: {
  hoje: DataISO;
  admin: boolean;
  filtro: FiltroOcorrencias;
  lista: OcorrenciaLista[];
  resumo: {
    abertas: number;
    notaMedia: number | null;
    avaliacoes: number;
    piorItem: { item: string; media: number; total: number } | null;
  };
  itens: Array<{ id: string; nome: string }>;
}) {
  const [registrando, setRegistrando] = useState(false);
  const [relatorio, setRelatorio] = useState(false);
  const [resolvendo, setResolvendo] = useState<OcorrenciaLista | null>(null);
  const [ocultando, setOcultando] = useState<OcorrenciaLista | null>(null);
  const chaveRegistrar = useChaveDeAbertura("registrar", registrando);
  const chaveResolver = useChaveDeAbertura("resolver", resolvendo?.id ?? null);
  const chaveOcultar = useChaveDeAbertura("ocultar", ocultando?.id ?? null);

  return (
    <>
      <CabecalhoPagina
        titulo="Ocorrências"
        subtitulo={`${formatarData(filtro.de)} a ${formatarData(filtro.ate)}`}
        acoes={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variante="vidro"
              icone={<FileDown size={16} strokeWidth={1.5} />}
              onClick={() => setRelatorio(true)}
            >
              Gerar relatório PDF
            </Button>
            <Button
              variante="primario"
              icone={<MessageSquarePlus size={16} strokeWidth={1.5} />}
              onClick={() => setRegistrando(true)}
            >
              Registrar ocorrência
            </Button>
          </div>
        }
      />

      <section
        aria-label="Resumo do período"
        className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <Numero titulo="Ocorrências abertas" valor={formatarNumero(resumo.abertas)} />
        <Numero
          titulo="Nota média dos alunos"
          valor={resumo.notaMedia === null ? "–" : resumo.notaMedia.toLocaleString("pt-BR")}
          testId="nota-media"
        />
        <Numero
          titulo="Avaliações"
          valor={formatarNumero(resumo.avaliacoes)}
          testId="total-avaliacoes"
        />
        <Numero
          titulo="Item com pior nota"
          valor={resumo.piorItem ? resumo.piorItem.item : "–"}
          detalhe={
            resumo.piorItem ? `Média ${resumo.piorItem.media.toLocaleString("pt-BR")}` : undefined
          }
        />
      </section>

      <Filtros filtro={filtro} itens={itens} />

      <section
        aria-label="Ocorrências e avaliações"
        className="surface-strong rounded-panel p-2 md:p-3"
      >
        {lista.length === 0 ? (
          <p className="py-10 text-center text-base text-secondary">Nada registrado no período.</p>
        ) : (
          <ul className="flex flex-col">
            {lista.map((o) => (
              <Linha
                key={o.id}
                o={o}
                admin={admin}
                onResolver={() => setResolvendo(o)}
                onOcultar={() => setOcultando(o)}
              />
            ))}
          </ul>
        )}
      </section>

      <Registrar
        key={chaveRegistrar}
        aberto={registrando}
        hoje={hoje}
        onFechar={() => setRegistrando(false)}
      />
      <Resolver key={chaveResolver} ocorrencia={resolvendo} onFechar={() => setResolvendo(null)} />
      <Ocultar key={chaveOcultar} ocorrencia={ocultando} onFechar={() => setOcultando(null)} />
      <Relatorio
        aberto={relatorio}
        filtro={filtro}
        admin={admin}
        onFechar={() => setRelatorio(false)}
      />
    </>
  );
}

function Numero({
  titulo,
  valor,
  detalhe,
  testId,
}: {
  titulo: string;
  valor: string;
  detalhe?: string;
  testId?: string;
}) {
  return (
    <div className="surface-strong rounded-card px-4 py-3">
      <p className="text-sm text-secondary">{titulo}</p>
      <p className="tabular truncate text-lg font-semibold" data-testid={testId}>
        {valor}
      </p>
      {detalhe && <p className="text-sm text-secondary">{detalhe}</p>}
    </div>
  );
}

// Filtros (na URL) -----------------------------------------------------------------------

function Filtros({
  filtro,
  itens,
}: {
  filtro: FiltroOcorrencias;
  itens: Array<{ id: string; nome: string }>;
}) {
  const router = useRouter();
  const caminho = usePathname();
  const [de, setDe] = useState(filtro.de);
  const [ate, setAte] = useState(filtro.ate);
  const aplicar = (novo: Partial<Record<string, string | undefined>>) => {
    const atual: Record<string, string | undefined> = {
      origem: filtro.origem,
      de: filtro.de,
      ate: filtro.ate,
      item: filtro.itemId,
      tipo: filtro.tipo,
      gravidade: filtro.gravidade,
      nota: filtro.nota ? String(filtro.nota) : undefined,
      status: filtro.status,
      ...novo,
    };
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(atual)) if (v && v !== "TODOS") p.set(k, v);
    router.replace(`${caminho}?${p.toString()}`, { scroll: false });
  };
  const todos = { valor: "TODOS", rotulo: "Todos" };
  return (
    <div className="surface-strong mb-3 flex flex-col gap-3 rounded-panel p-4">
      <div className="flex flex-wrap items-end gap-2">
        <Segmented
          rotulo="Origem"
          tamanho="sm"
          valor={filtro.origem}
          onChange={(origem) => aplicar({ origem })}
          opcoes={[
            { valor: "TODAS", rotulo: "Todas" },
            { valor: "EQUIPE", rotulo: "Equipe" },
            { valor: "ALUNO", rotulo: "Alunos" },
          ]}
        />
        <Input rotulo="De" type="date" value={de} onChange={(e) => setDe(e.target.value)} />
        <Input rotulo="Até" type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
        <Button tamanho="sm" variante="vidro" onClick={() => aplicar({ de, ate })}>
          Aplicar período
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-secondary">Item</span>
          <Seletor
            rotulo="Item"
            valor={filtro.itemId ?? "TODOS"}
            onChange={(v) => aplicar({ item: v })}
            opcoes={[todos, ...itens.map((i) => ({ valor: i.id, rotulo: i.nome }))]}
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-sm text-secondary">Tipo</span>
          <Seletor
            rotulo="Tipo"
            valor={filtro.tipo ?? "TODOS"}
            onChange={(v) => aplicar({ tipo: v })}
            opcoes={[
              todos,
              ...Object.entries(TIPOS_OCORRENCIA).map(([valor, rotulo]) => ({ valor, rotulo })),
            ]}
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-sm text-secondary">Gravidade</span>
          <Seletor
            rotulo="Gravidade"
            valor={filtro.gravidade ?? "TODOS"}
            onChange={(v) => aplicar({ gravidade: v })}
            opcoes={[
              todos,
              ...Object.entries(GRAVIDADES).map(([valor, rotulo]) => ({ valor, rotulo })),
            ]}
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-sm text-secondary">Nota</span>
          <Seletor
            rotulo="Nota"
            valor={filtro.nota ? String(filtro.nota) : "TODOS"}
            onChange={(v) => aplicar({ nota: v })}
            opcoes={[
              todos,
              ...[1, 2, 3, 4, 5].map((n) => ({ valor: String(n), rotulo: `Nota ${n}` })),
            ]}
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-sm text-secondary">Status</span>
          <Seletor
            rotulo="Status"
            valor={filtro.status ?? "TODOS"}
            onChange={(v) => aplicar({ status: v })}
            opcoes={[
              todos,
              ...Object.entries(STATUS_OCORRENCIA).map(([valor, rotulo]) => ({ valor, rotulo })),
            ]}
          />
        </div>
      </div>
    </div>
  );
}

// Lista ---------------------------------------------------------------------------------

function Linha({
  o,
  admin,
  onResolver,
  onOcultar,
}: {
  o: OcorrenciaLista;
  admin: boolean;
  onResolver: () => void;
  onOcultar: () => void;
}) {
  const router = useRouter();
  const { avisar } = useToast();
  const [pendente, iniciar] = useTransition();
  const status = (novo: "EM_ANALISE" | "ABERTA") =>
    iniciar(async () => {
      const r = await alterarStatusOcorrenciaAcao({ id: o.id, status: novo });
      avisar(r.ok ? (r.mensagem ?? "Atualizado.") : r.erro, r.ok ? "sucesso" : "erro");
      if (r.ok) router.refresh();
    });
  const descartar = () =>
    o.lote &&
    o.quantidadeAfetada &&
    iniciar(async () => {
      const r = await descartarLoteAcao({
        loteId: o.lote!.id,
        quantidade: o.quantidadeAfetada!,
        motivo: "AVARIADO",
        observacao: `Ocorrência de ${formatarDiaMes(o.data)}`,
        ocorrenciaId: o.id,
      });
      avisar(r.ok ? (r.mensagem ?? "Descartado.") : r.erro, r.ok ? "sucesso" : "erro");
      if (r.ok) router.refresh();
    });

  const aluno = o.origem === "ALUNO";
  return (
    <li
      data-testid={`ocorrencia-${o.id}`}
      className={cn(
        "flex flex-col gap-2 border-b border-line px-3 py-3 last:border-0",
        o.oculta && "opacity-55",
      )}
    >
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge tom={aluno ? "destaque" : "neutro"}>{aluno ? "Aluno" : "Equipe"}</Badge>
        <span className="tabular text-secondary">{formatarData(o.data)}</span>
        {o.item && <span className="font-medium">{o.item}</span>}
        {o.lote?.codigo && <span className="text-secondary">· lote {o.lote.codigo}</span>}
        {o.tipo && (
          <span className="text-secondary">· {TIPOS_OCORRENCIA[o.tipo as TipoOcorrencia]}</span>
        )}
        {o.gravidade && (
          <Badge tom={TOM_GRAVIDADE[o.gravidade as Gravidade]}>
            {GRAVIDADES[o.gravidade as Gravidade]}
          </Badge>
        )}
        {aluno && o.nota !== null && (
          <span
            className="inline-flex items-center gap-0.5"
            role="img"
            aria-label={`Nota ${o.nota} de 5`}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                size={14}
                strokeWidth={1.5}
                className={n <= o.nota! ? "fill-accent text-accent" : "text-secondary"}
                aria-hidden
              />
            ))}
          </span>
        )}
        {!aluno && <Badge tom={TOM_STATUS[o.status]}>{STATUS_OCORRENCIA[o.status]}</Badge>}
        {o.oculta && <Badge>Oculta</Badge>}
      </div>
      {/* Texto sempre como texto (React escapa): comentarios de alunos nunca viram HTML. */}
      {o.texto && <p className="text-base whitespace-pre-line">{o.texto}</p>}
      {aluno && o.aspectos.length > 0 && (
        <p className="text-sm text-secondary">Citou: {o.aspectos.join(", ")}</p>
      )}
      {aluno && (o.turma || o.prontuario) && (
        <p className="text-sm text-secondary">
          {o.prontuario && (
            <>
              Prontuário{" "}
              <span className="tabular text-primary" data-testid="prontuario">
                {o.prontuario}
              </span>
            </>
          )}
          {o.prontuario && o.turma && " · "}
          {o.turma && `Turma ${o.turma}`}
        </p>
      )}
      {o.solucao && <p className="text-sm text-secondary">O que foi feito: {o.solucao}</p>}
      {o.oculta && o.motivoOcultacao && (
        <p className="text-sm text-secondary">Oculta: {o.motivoOcultacao}</p>
      )}
      {o.anexos.length > 0 && (
        <div className="flex gap-2">
          {o.anexos.map((a) => (
            <a
              key={a}
              href={`/api/anexos/${a}`}
              target="_blank"
              rel="noopener"
              className="focus-ring rounded-[10px]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/anexos/${a}?mini=1`}
                alt="Foto da ocorrência"
                className="size-16 rounded-[10px] object-cover"
              />
            </a>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {!aluno && o.status === "ABERTA" && (
          <Button
            tamanho="sm"
            variante="fantasma"
            disabled={pendente}
            onClick={() => status("EM_ANALISE")}
          >
            Em análise
          </Button>
        )}
        {!aluno && o.status !== "RESOLVIDA" && (
          <Button tamanho="sm" variante="vidro" onClick={onResolver}>
            Resolver
          </Button>
        )}
        {!aluno && o.lote && o.quantidadeAfetada && (
          <Button tamanho="sm" variante="fantasma" disabled={pendente} onClick={descartar}>
            Descartar {formatarNumero(o.quantidadeAfetada)} unidades do lote {o.lote.codigo ?? ""}
          </Button>
        )}
        {aluno && admin && (
          <Button tamanho="sm" variante="fantasma" onClick={onOcultar}>
            {o.oculta ? "Mostrar" : "Ocultar"}
          </Button>
        )}
      </div>
    </li>
  );
}

// Modais --------------------------------------------------------------------------------

interface Previa {
  entrega: {
    id: string;
    principal: { id: string; nome: string };
    bebida: { id: string; nome: string };
  } | null;
  lotes: Array<{ id: string; itemId: string; codigoLote: string | null; validade: string }>;
}

function Registrar({
  aberto,
  hoje,
  onFechar,
}: {
  aberto: boolean;
  hoje: DataISO;
  onFechar: () => void;
}) {
  const router = useRouter();
  const { avisar } = useToast();
  const [data, setData] = useState(hoje);
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [itemId, setItemId] = useState<string | null>(null);
  const [loteId, setLoteId] = useState<string | null>(null);
  const [tipo, setTipo] = useState<TipoOcorrencia>("QUALIDADE");
  const [gravidade, setGravidade] = useState<Gravidade>("MEDIA");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  useEffect(() => {
    if (!aberto) return;
    let vivo = true;
    previaOcorrenciaAcao({ data })
      .then((r) => {
        if (vivo && "lotes" in r) {
          setPrevia(r);
          setItemId(r.entrega?.principal.id ?? null);
          setLoteId(null);
        }
      })
      // A previa so sugere entrega e lote; sem ela o formulario continua utilizavel.
      .catch(() => {
        if (vivo) setPrevia(null);
      });
    return () => {
      vivo = false;
    };
  }, [aberto, data]);

  const lotesDoItem = (previa?.lotes ?? []).filter((l) => l.itemId === itemId);
  const enviar = (f: FormData) => {
    f.set("data", data);
    f.set("tipo", tipo);
    f.set("gravidade", gravidade);
    if (previa?.entrega) f.set("entregaId", previa.entrega.id);
    if (itemId) f.set("itemId", itemId);
    if (loteId) f.set("loteId", loteId);
    iniciar(async () => {
      const r = await registrarOcorrenciaAcao(f);
      if (r.ok) {
        avisar(r.mensagem ?? "Ocorrência registrada.", "sucesso");
        onFechar();
        router.refresh();
      } else setErro(r.erro);
    });
  };

  return (
    <Modal
      aberto={aberto}
      onFechar={onFechar}
      titulo="Registrar ocorrência"
      descricao="Casos especiais da entrega: qualidade, quantidade, atraso, reação alérgica, embalagem."
    >
      <form action={enviar} className="flex flex-col gap-4">
        <Input
          rotulo="Data"
          type="date"
          value={data}
          max={hoje}
          onChange={(e) => setData(e.target.value)}
        />
        <p className="text-sm text-secondary" data-testid="entrega-relacionada">
          {previa?.entrega
            ? `Entrega: ${previa.entrega.principal.nome} + ${previa.entrega.bebida.nome}`
            : "Sem entrega nesse dia."}
        </p>
        {previa?.entrega && (
          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-secondary">Item afetado</span>
            <Segmented
              rotulo="Item afetado"
              valor={itemId ?? previa.entrega.principal.id}
              onChange={(v) => {
                setItemId(v);
                setLoteId(null);
              }}
              opcoes={[
                { valor: previa.entrega.principal.id, rotulo: previa.entrega.principal.nome },
                { valor: previa.entrega.bebida.id, rotulo: previa.entrega.bebida.nome },
              ]}
            />
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-secondary">Tipo</span>
            <Seletor
              rotulo="Tipo da ocorrência"
              valor={tipo}
              onChange={(v) => setTipo(v as TipoOcorrencia)}
              opcoes={Object.entries(TIPOS_OCORRENCIA).map(([valor, rotulo]) => ({
                valor,
                rotulo,
              }))}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-secondary">Gravidade</span>
            <Segmented
              rotulo="Gravidade"
              valor={gravidade}
              onChange={setGravidade}
              opcoes={Object.entries(GRAVIDADES).map(([valor, rotulo]) => ({
                valor: valor as Gravidade,
                rotulo,
              }))}
            />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="texto-ocorrencia" className="text-sm text-secondary">
            Descrição
          </label>
          <textarea
            id="texto-ocorrencia"
            name="texto"
            rows={3}
            maxLength={1000}
            required
            className="focus-ring rounded-[12px] border border-tinta/10 bg-campo px-3 py-2 text-base text-primary outline-none"
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-secondary">Lote (opcional)</span>
            <Seletor
              rotulo="Lote"
              valor={loteId}
              onChange={setLoteId}
              placeholder={lotesDoItem.length ? "Escolher" : "Sem lote baixado"}
              desabilitado={lotesDoItem.length === 0}
              opcoes={lotesDoItem.map((l) => ({
                valor: l.id,
                rotulo: `${l.codigoLote ? `Lote ${l.codigoLote}` : "Sem código"} · vence ${formatarDiaMes(l.validade)}`,
              }))}
            />
          </div>
          <Input
            rotulo="Quantidade afetada (opcional)"
            name="quantidadeAfetada"
            inputMode="numeric"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="fotos-ocorrencia" className="text-sm text-secondary">
            Fotos (até 3, JPEG, PNG ou WebP, 5 MB cada)
          </label>
          <input
            id="fotos-ocorrencia"
            name="fotos"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="focus-ring text-sm text-secondary file:mr-3 file:rounded-pill file:border-0 file:bg-tinta/10 file:px-3 file:py-1.5 file:text-primary"
          />
        </div>
        {erro && (
          <p
            role="alert"
            className="rounded-[12px] bg-danger/12 px-3 py-2 text-sm text-danger-text"
          >
            {erro}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variante="fantasma" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" variante="primario" carregando={pendente}>
            Registrar
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function Resolver({
  ocorrencia,
  onFechar,
}: {
  ocorrencia: OcorrenciaLista | null;
  onFechar: () => void;
}) {
  const router = useRouter();
  const { avisar } = useToast();
  const [solucao, setSolucao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <Modal
      aberto={ocorrencia !== null}
      onFechar={onFechar}
      titulo="Resolver ocorrência"
      largura="sm"
      rodape={
        <>
          <Button variante="fantasma" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            variante="primario"
            carregando={pendente}
            onClick={() =>
              ocorrencia &&
              iniciar(async () => {
                const r = await alterarStatusOcorrenciaAcao({
                  id: ocorrencia.id,
                  status: "RESOLVIDA",
                  solucao,
                });
                if (r.ok) {
                  avisar("Ocorrência resolvida.", "sucesso");
                  onFechar();
                  router.refresh();
                } else setErro(r.erro);
              })
            }
          >
            Marcar como resolvida
          </Button>
        </>
      }
    >
      <Input
        rotulo="O que foi feito"
        value={solucao}
        maxLength={1000}
        onChange={(e) => setSolucao(e.target.value)}
        erro={erro}
      />
    </Modal>
  );
}

function Ocultar({
  ocorrencia,
  onFechar,
}: {
  ocorrencia: OcorrenciaLista | null;
  onFechar: () => void;
}) {
  const router = useRouter();
  const { avisar } = useToast();
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const mostrar = ocorrencia?.oculta;
  return (
    <Modal
      aberto={ocorrencia !== null}
      onFechar={onFechar}
      titulo={mostrar ? "Mostrar avaliação" : "Ocultar avaliação"}
      descricao="Avaliações ocultas não entram nas médias nem no relatório. Fica registrado na auditoria."
      largura="sm"
      rodape={
        <>
          <Button variante="fantasma" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            variante={mostrar ? "primario" : "perigo"}
            carregando={pendente}
            onClick={() =>
              ocorrencia &&
              iniciar(async () => {
                const r = await ocultarAvaliacaoAcao({
                  id: ocorrencia.id,
                  oculta: !mostrar,
                  motivo,
                });
                if (r.ok) {
                  avisar(r.mensagem ?? "Feito.", "sucesso");
                  onFechar();
                  router.refresh();
                } else setErro(r.erro);
              })
            }
          >
            {mostrar ? "Mostrar" : "Ocultar"}
          </Button>
        </>
      }
    >
      {!mostrar && (
        <Input
          rotulo="Motivo"
          value={motivo}
          maxLength={200}
          placeholder="Ex.: ofensiva, spam"
          onChange={(e) => setMotivo(e.target.value)}
          erro={erro}
        />
      )}
    </Modal>
  );
}

function Relatorio({
  aberto,
  filtro,
  admin,
  onFechar,
}: {
  aberto: boolean;
  filtro: FiltroOcorrencias;
  admin: boolean;
  onFechar: () => void;
}) {
  const [comentarios, setComentarios] = useState(true);
  const [equipe, setEquipe] = useState(true);
  const [fotos, setFotos] = useState(false);
  // Padrao: sem prontuarios. So admin pode incluir, e o PDF sai com eles mascarados.
  const [prontuarios, setProntuarios] = useState(false);
  const p = new URLSearchParams({ de: filtro.de, ate: filtro.ate });
  if (filtro.origem !== "TODAS") p.set("origem", filtro.origem);
  if (filtro.itemId) p.set("item", filtro.itemId);
  p.set("comentarios", comentarios ? "1" : "0");
  p.set("equipe", equipe ? "1" : "0");
  p.set("fotos", fotos ? "1" : "0");
  if (admin && prontuarios) p.set("prontuarios", "1");
  return (
    <Modal
      aberto={aberto}
      onFechar={onFechar}
      titulo="Relatório de avaliações"
      descricao={`Período ${formatarData(filtro.de)} a ${formatarData(filtro.ate)}${filtro.origem !== "TODAS" ? `, origem ${filtro.origem === "ALUNO" ? "alunos" : "equipe"}` : ""}${filtro.itemId ? ", item filtrado" : ""}. Resumo, notas por item, pontos mais citados, ocorrências e comentários.`}
      largura="sm"
      rodape={
        <>
          <Button variante="fantasma" onClick={onFechar}>
            Cancelar
          </Button>
          <a
            href={`/api/relatorios/avaliacoes?${p.toString()}`}
            download
            onClick={onFechar}
            className="pressable focus-ring glass glass-tint-accent glass-interativo inline-flex h-10 items-center rounded-pill px-4 text-base font-medium text-white"
          >
            Baixar PDF
          </a>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Switch rotulo="Incluir comentários" marcado={comentarios} onChange={setComentarios} />
        <Switch rotulo="Incluir ocorrências da equipe" marcado={equipe} onChange={setEquipe} />
        <Switch
          rotulo="Incluir fotos"
          descricao="Comprimidas. Deixam o arquivo maior."
          marcado={fotos}
          onChange={setFotos}
        />
        {admin && (
          <Switch
            rotulo="Incluir prontuários"
            descricao="Saem mascarados no PDF (CJ30•••45)."
            marcado={prontuarios}
            onChange={setProntuarios}
          />
        )}
      </div>
    </Modal>
  );
}
