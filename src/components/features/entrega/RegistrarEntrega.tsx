"use client";

import { ClipboardCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatarDiaMes, nomeDoDia, type DataISO } from "@/domain/datas";
import { formatarNumero } from "@/domain/estoque";
import { useAoAbrir } from "@/lib/use-ao-abrir";
import { registrarEntregaAcao } from "@/server/actions/negocio";

/** Dados da entrega para o modal (vem de `dadosRegistroEntrega` no servidor). */
export interface EntregaParaRegistro {
  data: DataISO;
  status: "PLANEJADA" | "ENTREGUE" | "CANCELADA";
  principal: { nome: string; categoria: "LANCHE" | "BEBIDA" | "BISCOITO" };
  bebida: { nome: string };
  planejada: number;
  quantidadePrincipal: number | null;
  quantidadeBebida: number | null;
  saldoPrincipal: number | null;
  saldoBebida: number | null;
  observacao: string | null;
}

/** "Entregues 285 de 300 planejados" quando a quantidade real difere da planejada. */
export function textoEntregue(e: Pick<EntregaParaRegistro, "quantidadePrincipal" | "planejada">) {
  if (e.quantidadePrincipal === null || e.quantidadePrincipal === e.planejada) return null;
  return `Entregues ${formatarNumero(e.quantidadePrincipal)} de ${formatarNumero(e.planejada)} planejados`;
}

const linkRecebimento =
  "pressable focus-ring glass glass-tint-accent glass-interativo inline-flex h-10 items-center rounded-pill px-4 text-base font-medium text-white";

/**
 * Botao "Registrar entrega" (ou "Corrigir quantidade", se ja entregue) e o modal com as
 * quantidades realmente entregues. O Cardapio e o Estoque usam este mesmo componente,
 * que chama a mesma Server Action.
 */
export function RegistrarEntrega({
  entrega,
  tamanho = "sm",
}: {
  entrega: EntregaParaRegistro;
  tamanho?: "sm" | "md";
}) {
  const [aberto, setAberto] = useState(false);
  const corrigir = entrega.status === "ENTREGUE";
  if (entrega.status === "CANCELADA") return null;
  return (
    <>
      <Button
        tamanho={tamanho}
        variante={corrigir ? "vidro" : "primario"}
        icone={<ClipboardCheck size={16} strokeWidth={1.5} />}
        onClick={() => setAberto(true)}
      >
        {corrigir ? "Corrigir quantidade" : "Registrar entrega"}
      </Button>
      <ModalRegistro entrega={entrega} aberto={aberto} onFechar={() => setAberto(false)} />
    </>
  );
}

function ModalRegistro({
  entrega,
  aberto,
  onFechar,
}: {
  entrega: EntregaParaRegistro;
  aberto: boolean;
  onFechar: () => void;
}) {
  const router = useRouter();
  const { avisar } = useToast();
  const [pendente, iniciar] = useTransition();
  const corrigir = entrega.status === "ENTREGUE";
  const biscoito = entrega.principal.categoria === "BISCOITO";

  const inicialPrincipal = String(entrega.quantidadePrincipal ?? entrega.planejada);
  const inicialBebida = String(entrega.quantidadeBebida ?? entrega.planejada);
  const [principal, setPrincipal] = useState(inicialPrincipal);
  const [bebida, setBebida] = useState(inicialBebida);
  const [observacao, setObservacao] = useState("");
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [semEstoque, setSemEstoque] = useState(false);
  const [tremer, setTremer] = useState(0);

  useAoAbrir(aberto, () => {
    setPrincipal(inicialPrincipal);
    setBebida(inicialBebida);
    setObservacao("");
    setMotivo("");
    setErro(null);
    setSemEstoque(false);
  });

  const qPrincipal = Number(principal);
  const qBebida = Number(bebida);
  const inteiro = (v: string) => /^\d+$/.test(v);
  const erroPrincipal = !inteiro(principal)
    ? "Use um número inteiro de 0 em diante."
    : entrega.saldoPrincipal !== null && qPrincipal > entrega.saldoPrincipal
      ? `Estoque insuficiente de ${entrega.principal.nome}: ${formatarNumero(entrega.saldoPrincipal)} disponíveis.`
      : null;
  const erroBebida = !inteiro(bebida)
    ? "Use um número inteiro de 0 em diante."
    : entrega.saldoBebida !== null && qBebida > entrega.saldoBebida
      ? `Estoque insuficiente de ${entrega.bebida.nome}: ${formatarNumero(entrega.saldoBebida)} disponíveis.`
      : null;
  const faltaEstoque =
    (entrega.saldoPrincipal !== null &&
      inteiro(principal) &&
      qPrincipal > entrega.saldoPrincipal) ||
    (entrega.saldoBebida !== null && inteiro(bebida) && qBebida > entrega.saldoBebida);
  const faltaMotivo = corrigir && motivo.trim() === "";

  const confirmar = () => {
    if (erroPrincipal || erroBebida || faltaMotivo) {
      setTremer((t) => t + 1);
      return;
    }
    iniciar(async () => {
      const r = await registrarEntregaAcao({
        data: entrega.data,
        quantidadePrincipal: qPrincipal,
        quantidadeBebida: qBebida,
        observacao,
        motivo: corrigir ? motivo : undefined,
      });
      if (r.ok) {
        avisar(r.mensagem, "sucesso");
        onFechar();
        router.refresh();
      } else {
        setErro(r.erro);
        setSemEstoque("faltaEstoque" in r && !!r.faltaEstoque);
        setTremer((t) => t + 1);
      }
    });
  };

  const nome = nomeDoDia(entrega.data);
  return (
    <Modal
      aberto={aberto}
      onFechar={onFechar}
      titulo={corrigir ? "Corrigir quantidade" : "Registrar entrega"}
      descricao={`${nome.charAt(0).toUpperCase()}${nome.slice(1)}, ${formatarDiaMes(entrega.data)} · ${entrega.principal.nome} e ${entrega.bebida.nome} · ${formatarNumero(entrega.planejada)} planejados`}
      rodape={
        <>
          <Button variante="fantasma" onClick={onFechar}>
            Cancelar
          </Button>
          {(faltaEstoque || semEstoque) && (
            <Link href="/estoque?receber=1" className={linkRecebimento}>
              Registrar recebimento
            </Link>
          )}
          <Button
            variante="primario"
            onClick={confirmar}
            carregando={pendente}
            disabled={faltaEstoque}
          >
            {corrigir ? "Salvar correção" : "Confirmar entrega"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            rotulo={biscoito ? "Biscoitos entregues" : "Lanches entregues"}
            type="number"
            inputMode="numeric"
            min={0}
            max={entrega.saldoPrincipal ?? undefined}
            step={1}
            value={principal}
            onChange={(e) => {
              setPrincipal(e.target.value);
              setErro(null);
            }}
            erro={erroPrincipal}
            tremer={erroPrincipal ? tremer : 0}
            dica={
              entrega.saldoPrincipal !== null
                ? `${formatarNumero(entrega.saldoPrincipal)} disponíveis`
                : undefined
            }
            data-autofocus
          />
          <Input
            rotulo="Bebidas entregues"
            type="number"
            inputMode="numeric"
            min={0}
            max={entrega.saldoBebida ?? undefined}
            step={1}
            value={bebida}
            onChange={(e) => {
              setBebida(e.target.value);
              setErro(null);
            }}
            erro={erroBebida}
            tremer={erroBebida ? tremer : 0}
            dica={
              entrega.saldoBebida !== null
                ? `${formatarNumero(entrega.saldoBebida)} disponíveis`
                : undefined
            }
          />
        </div>
        {corrigir && (
          <Input
            rotulo="Motivo da correção"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            maxLength={200}
            required
            erro={faltaMotivo && tremer > 0 ? "Informe o motivo da correção." : null}
            tremer={faltaMotivo ? tremer : 0}
          />
        )}
        <Input
          rotulo="Observação"
          value={observacao}
          onChange={(e) => setObservacao(e.target.value)}
          maxLength={200}
          placeholder="Opcional"
        />
        {erro && (
          <p
            role="alert"
            className="rounded-[12px] bg-danger/12 px-3 py-2 text-sm text-danger-text"
          >
            {erro}
          </p>
        )}
      </div>
    </Modal>
  );
}
