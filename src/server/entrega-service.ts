import "server-only";
import { z } from "zod";
import { ehDataISO, formatarDiaMes, hojeNaEscola, type DataISO } from "@/domain/datas";
import { registrarAuditoria } from "@/lib/auditoria";
import { db } from "@/lib/db";
import { carregarConfiguracao } from "./consultas";
import { baixarEntrega, estornarEntrega, saldoParaEntrega } from "./estoque-service";

const quantidade = z
  .number({ error: "Informe a quantidade." })
  .int("Use números inteiros.")
  .min(0, "A quantidade não pode ser negativa.")
  .max(100_000, "Quantidade acima do limite.");

export const schemaRegistroEntrega = z.object({
  data: z.string().refine(ehDataISO, "Data inválida."),
  quantidadePrincipal: quantidade,
  quantidadeBebida: quantidade,
  observacao: z.string().trim().max(200).optional(),
  /** Obrigatorio na correcao de uma entrega ja registrada. */
  motivo: z.string().trim().max(200).optional(),
});

export type ResultadoRegistroEntrega =
  | { ok: true; mensagem: string }
  | { ok: false; erro: string; faltaEstoque?: { itemId: string; nome: string } };

/** A entrega mudou entre a leitura e a gravacao (outra aba, outro usuario). */
export class EntregaAlterada extends Error {
  constructor() {
    super("entrega alterada");
  }
}

export const MENSAGEM_ENTREGA_ALTERADA =
  "Esta entrega acabou de ser alterada por outra pessoa. Confira e tente de novo.";

class SemEstoque extends Error {
  constructor(public resultado: ResultadoRegistroEntrega) {
    super("sem estoque");
  }
}

/** "Entregues 285 de 300 planejados" quando a quantidade real difere da planejada. */
export function textoDiferenca(entregue: number, planejada: number): string | null {
  if (entregue === planejada) return null;
  return `Entregues ${entregue.toLocaleString("pt-BR")} de ${planejada.toLocaleString("pt-BR")} planejados`;
}

/**
 * Registra a quantidade realmente entregue (item principal e bebida) e marca a entrega
 * como "Entregue". A baixa FEFO usa as quantidades informadas. Se a entrega ja estava
 * entregue, e uma correcao: estorna as saidas anteriores nos mesmos lotes e gera as
 * novas, numa transacao, com motivo obrigatorio. Cardapio e Estoque chamam esta mesma
 * funcao (pela mesma Server Action).
 *
 * Permissoes: operador registra so o dia de hoje; admin registra hoje e corrige dias
 * anteriores; ninguem registra dia futuro.
 */
export async function registrarEntrega(
  entrada: unknown,
  usuario: { id: string; papel: string },
  hoje: DataISO = hojeNaEscola(),
): Promise<ResultadoRegistroEntrega> {
  const dados = schemaRegistroEntrega.safeParse(entrada);
  if (!dados.success) {
    return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
  }
  const { data, quantidadePrincipal, quantidadeBebida } = dados.data;
  const observacao = dados.data.observacao || null;
  const motivo = dados.data.motivo || null;

  if (data > hoje) return { ok: false, erro: "Não é possível registrar uma entrega futura." };
  if (data < hoje && usuario.papel !== "ADMIN") {
    return { ok: false, erro: "Apenas administradores corrigem entregas de dias anteriores." };
  }

  const entrega = await db.entrega.findUnique({
    where: { data },
    include: { itemPrincipal: true, bebida: true },
  });
  if (!entrega) return { ok: false, erro: "Não há entrega nesse dia." };
  if (entrega.status === "CANCELADA") {
    return { ok: false, erro: "Esta entrega foi cancelada. Volte-a para planejada antes." };
  }
  const correcao = entrega.status === "ENTREGUE";
  if (correcao && !motivo) {
    return { ok: false, erro: "Informe o motivo da correção." };
  }

  const planejada = entrega.quantidade ?? (await carregarConfiguracao()).alunosAtendidosPorDia;
  const antes = correcao
    ? { principal: entrega.quantidadePrincipal, bebida: entrega.quantidadeBebida }
    : null;

  try {
    await db.$transaction(async (tx) => {
      // Trava otimista: se outra pessoa (ou um clique duplo) mudou a entrega depois da
      // leitura acima, nada e gravado. No PostgreSQL esta linha tambem trava a entrega ate o
      // fim da transacao, entao a segunda requisicao espera e nao baixa o estoque de novo.
      const travada = await tx.entrega.updateMany({
        where: { id: entrega.id, atualizadoEm: entrega.atualizadoEm },
        data: { atualizadoEm: new Date() },
      });
      if (travada.count === 0) throw new EntregaAlterada();
      if (correcao) {
        await estornarEntrega(tx, entrega, usuario.id, `Correção de quantidade: ${motivo}`);
      }
      const baixa = await baixarEntrega(
        tx,
        entrega,
        { principal: quantidadePrincipal, bebida: quantidadeBebida },
        usuario.id,
        { mensagemCurta: true },
      );
      if (!baixa.ok) throw new SemEstoque(baixa);
      await tx.entrega.update({
        where: { id: entrega.id },
        data: {
          status: "ENTREGUE",
          quantidadePrincipal,
          quantidadeBebida,
          observacao: observacao ?? entrega.observacao,
        },
      });
    });
  } catch (erro) {
    if (erro instanceof SemEstoque) return erro.resultado;
    if (erro instanceof EntregaAlterada) return { ok: false, erro: MENSAGEM_ENTREGA_ALTERADA };
    throw erro;
  }

  await registrarAuditoria(correcao ? "entrega_corrigida" : "entrega_registrada", {
    usuarioId: usuario.id,
    alvo: data,
    detalhes: {
      planejada,
      quantidadePrincipal,
      quantidadeBebida,
      antes,
      motivo,
      observacao,
    },
  });

  const diferenca = textoDiferenca(quantidadePrincipal, planejada);
  const dia = formatarDiaMes(data);
  const base = correcao ? `Quantidade de ${dia} corrigida.` : `Entrega de ${dia} registrada.`;
  return { ok: true, mensagem: diferenca ? `${base} ${diferenca}.` : base };
}

export interface DadosRegistroEntrega {
  data: DataISO;
  status: "PLANEJADA" | "ENTREGUE" | "CANCELADA";
  principal: { nome: string; categoria: "LANCHE" | "BEBIDA" | "BISCOITO" };
  bebida: { nome: string };
  planejada: number;
  quantidadePrincipal: number | null;
  quantidadeBebida: number | null;
  /** Saldo utilizavel para esta entrega; null = item nao controlado (sem limite). */
  saldoPrincipal: number | null;
  saldoBebida: number | null;
  observacao: string | null;
}

/** O que o modal "Registrar entrega" precisa: itens, quantidade planejada e saldos. */
export async function dadosRegistroEntrega(
  datas: DataISO[],
): Promise<Record<DataISO, DadosRegistroEntrega>> {
  if (datas.length === 0) return {};
  const [config, entregas] = await Promise.all([
    carregarConfiguracao(),
    db.entrega.findMany({
      where: { data: { in: datas } },
      include: { itemPrincipal: true, bebida: true },
    }),
  ]);
  const resultado: Record<DataISO, DadosRegistroEntrega> = {};
  for (const e of entregas) {
    const [saldoPrincipal, saldoBebida] = await Promise.all([
      saldoParaEntrega(e.itemPrincipalId, e.data, e.id),
      saldoParaEntrega(e.bebidaId, e.data, e.id),
    ]);
    resultado[e.data] = {
      data: e.data,
      status: e.status,
      principal: { nome: e.itemPrincipal.nome, categoria: e.itemPrincipal.categoria },
      bebida: { nome: e.bebida.nome },
      planejada: e.quantidade ?? config.alunosAtendidosPorDia,
      quantidadePrincipal: e.quantidadePrincipal,
      quantidadeBebida: e.quantidadeBebida,
      saldoPrincipal,
      saldoBebida,
      observacao: e.observacao,
    };
  }
  return resultado;
}
