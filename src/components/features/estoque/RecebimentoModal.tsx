"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Seletor } from "@/components/ui/Seletor";
import { useToast } from "@/components/ui/Toast";
import { formatarDiaMes, somarDias, type DataISO } from "@/domain/datas";
import { centavosParaTexto, formatarReais, lerReais } from "@/domain/estoque";
import { registrarRecebimentoAcao } from "@/server/actions/negocio";
import { BuscaProduto, type ProdutoOpcao } from "./BuscaProduto";

interface Linha {
  chave: number;
  itemId: string | null;
  quantidade: string;
  validade: string;
  codigoLote: string;
  custo: string;
}

const NOVO = "__novo__";

/** Modal "Registrar recebimento": cada linha vira um lote com validade e custo. */
export function RecebimentoModal({
  aberto,
  onFechar,
  hoje,
  produtos,
  fornecedores,
  ultimosCustos,
}: {
  aberto: boolean;
  onFechar: () => void;
  hoje: DataISO;
  produtos: Array<ProdutoOpcao & { custoReferenciaCentavos: number }>;
  fornecedores: Array<{ id: string; nome: string; ativo: boolean }>;
  ultimosCustos: Record<string, number>;
}) {
  const router = useRouter();
  const { avisar } = useToast();
  const [data, setData] = useState(hoje);
  const [fornecedor, setFornecedor] = useState<string | null>(null);
  const [novoFornecedor, setNovoFornecedor] = useState("");
  const [documento, setDocumento] = useState("");
  const [observacao, setObservacao] = useState("");
  const [linhas, setLinhas] = useState<Linha[]>([
    { chave: 1, itemId: null, quantidade: "", validade: "", codigoLote: "", custo: "" },
  ]);
  const [erro, setErro] = useState<string | null>(null);
  const [tremer, setTremer] = useState(0);
  const [pendente, iniciar] = useTransition();

  const alterar = (chave: number, campos: Partial<Linha>) =>
    setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, ...campos } : l)));
  const custoPadrao = (itemId: string) => {
    const p = produtos.find((x) => x.id === itemId);
    return centavosParaTexto(ultimosCustos[itemId] ?? p?.custoReferenciaCentavos ?? 0);
  };
  const total = linhas.reduce((s, l) => {
    const q = Number(l.quantidade);
    const c = lerReais(l.custo);
    return Number.isInteger(q) && q > 0 && c !== null ? s + q * c : s;
  }, 0);

  const salvar = () => {
    const convertidas = linhas.map((l) => ({
      itemId: l.itemId,
      quantidade: Number(l.quantidade),
      validade: l.validade,
      codigoLote: l.codigoLote,
      custoUnitarioCentavos: lerReais(l.custo),
    }));
    const invalida = convertidas.find(
      (l) =>
        !l.itemId ||
        !Number.isInteger(l.quantidade) ||
        l.quantidade <= 0 ||
        !l.validade ||
        l.custoUnitarioCentavos === null,
    );
    if (invalida) {
      setErro("Preencha produto, quantidade maior que 0, validade e custo em cada linha.");
      setTremer((n) => n + 1);
      return;
    }
    iniciar(async () => {
      const r = await registrarRecebimentoAcao({
        data,
        fornecedorId: fornecedor && fornecedor !== NOVO ? fornecedor : null,
        novoFornecedor: fornecedor === NOVO ? novoFornecedor : undefined,
        documento,
        observacao,
        linhas: convertidas,
      });
      if (r.ok) {
        avisar(r.mensagem ?? "Recebimento registrado.", "sucesso");
        onFechar();
        router.refresh();
      } else {
        setErro(r.erro);
        setTremer((n) => n + 1);
      }
    });
  };

  return (
    <Modal
      aberto={aberto}
      onFechar={onFechar}
      titulo="Registrar recebimento"
      descricao="Cada produto recebido vira um lote com validade e custo."
      rodape={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <p className="tabular text-base">
            Total do recebimento:{" "}
            <strong data-testid="total-recebimento">{formatarReais(total)}</strong>
          </p>
          <div className="flex gap-2">
            <Button variante="fantasma" onClick={onFechar}>
              Cancelar
            </Button>
            <Button variante="primario" onClick={salvar} carregando={pendente}>
              Salvar recebimento
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            rotulo="Data do recebimento"
            type="date"
            value={data}
            max={hoje}
            onChange={(e) => setData(e.target.value)}
          />
          <Input
            rotulo="Nota fiscal / documento"
            value={documento}
            maxLength={60}
            placeholder="Opcional"
            onChange={(e) => setDocumento(e.target.value)}
          />
          <div className="flex flex-col gap-1.5">
            <span className="text-sm text-secondary">Fornecedor</span>
            <Seletor
              rotulo="Fornecedor"
              valor={fornecedor}
              onChange={setFornecedor}
              placeholder="Opcional"
              opcoes={[
                ...fornecedores
                  .filter((f) => f.ativo)
                  .map((f) => ({ valor: f.id, rotulo: f.nome })),
                { valor: NOVO, rotulo: "Novo fornecedor" },
              ]}
            />
          </div>
          {fornecedor === NOVO && (
            <Input
              rotulo="Nome do novo fornecedor"
              value={novoFornecedor}
              maxLength={80}
              onChange={(e) => setNovoFornecedor(e.target.value)}
            />
          )}
        </div>

        <ul className="flex flex-col gap-3">
          {linhas.map((l, i) => {
            const vencida = l.validade && l.validade < data;
            const vencendo = l.validade && !vencida && l.validade < somarDias(data, 7);
            return (
              <li
                key={l.chave}
                className="inset-fill flex flex-col gap-3 rounded-card p-3"
                data-testid="linha-recebimento"
              >
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <BuscaProduto
                      rotulo={`Produto ${i + 1}`}
                      produtos={produtos}
                      valor={l.itemId}
                      onChange={(id) =>
                        alterar(l.chave, { itemId: id, custo: l.custo || custoPadrao(id) })
                      }
                    />
                  </div>
                  {linhas.length > 1 && (
                    <IconButton
                      rotulo={`Remover produto ${i + 1}`}
                      onClick={() => setLinhas((ls) => ls.filter((x) => x.chave !== l.chave))}
                    >
                      <Trash2 size={16} strokeWidth={1.5} />
                    </IconButton>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Input
                    rotulo="Quantidade"
                    inputMode="numeric"
                    value={l.quantidade}
                    onChange={(e) =>
                      alterar(l.chave, { quantidade: e.target.value.replace(/\D/g, "") })
                    }
                  />
                  <Input
                    rotulo="Validade"
                    type="date"
                    value={l.validade}
                    onChange={(e) => alterar(l.chave, { validade: e.target.value })}
                  />
                  <Input
                    rotulo="Lote"
                    value={l.codigoLote}
                    maxLength={40}
                    placeholder="Opcional"
                    onChange={(e) => alterar(l.chave, { codigoLote: e.target.value })}
                  />
                  <Input
                    rotulo="Custo unitário (R$)"
                    inputMode="decimal"
                    value={l.custo}
                    placeholder="0,00"
                    onChange={(e) => alterar(l.chave, { custo: e.target.value })}
                  />
                </div>
                {(vencida || vencendo) && (
                  <p className="rounded-[10px] bg-danger/12 px-3 py-1.5 text-sm text-danger-text">
                    {vencida
                      ? `Validade já passou (${formatarDiaMes(l.validade)}).`
                      : `Vence em menos de 7 dias (${formatarDiaMes(l.validade)}).`}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        <Button
          variante="vidro"
          tamanho="sm"
          icone={<Plus size={14} strokeWidth={1.5} />}
          onClick={() =>
            setLinhas((ls) => [
              ...ls,
              {
                chave: Math.max(...ls.map((x) => x.chave)) + 1,
                itemId: null,
                quantidade: "",
                validade: "",
                codigoLote: "",
                custo: "",
              },
            ])
          }
        >
          Adicionar produto
        </Button>
        <Input
          rotulo="Observação"
          value={observacao}
          maxLength={200}
          placeholder="Opcional"
          onChange={(e) => setObservacao(e.target.value)}
          erro={erro}
          tremer={tremer}
        />
      </div>
    </Modal>
  );
}
