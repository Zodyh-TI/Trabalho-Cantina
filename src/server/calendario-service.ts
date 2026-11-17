import "server-only";
import { z } from "zod";
import { avisoMeta, textoContador } from "@/domain/ano-letivo";
import { diaDaSemana, ehDataISO, ehFimDeSemana, formatarDiaMes, nomeDoDia } from "@/domain/datas";
import { registrarAuditoria } from "@/lib/auditoria";
import { db } from "@/lib/db";
import type { Resultado } from "./cadastros-service";
import { resumoDoAno } from "./consultas";

const data = z.string().refine(ehDataISO, "Data inválida.");

export const MOTIVOS_NAO_PREVISTO = {
  FERIADO_MUNICIPAL: "Feriado municipal",
  PONTO_FACULTATIVO: "Ponto facultativo",
  SUSPENSAO_AULAS: "Suspensão de aulas",
  OUTRO: "Outro",
} as const;

export type MotivoNaoPrevisto = keyof typeof MOTIVOS_NAO_PREVISTO;

async function entregaDoDia(dia: string) {
  return db.entrega.findUnique({
    where: { data: dia },
    include: { itemPrincipal: true, bebida: true },
  });
}

export interface PreviaDia {
  letivo: boolean;
  entrega: { resumo: string; status: "PLANEJADA" | "ENTREGUE" | "CANCELADA" } | null;
}

/** O que existe num dia: usado pelo modal de feriado nao previsto antes de salvar. */
export async function previaDia(
  entrada: unknown,
): Promise<PreviaDia | { ok: false; erro: string }> {
  const dados = z.object({ data }).safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Data inválida." };
  const dia = dados.data.data;
  const [registro, entrega] = await Promise.all([
    db.diaLetivo.findUnique({ where: { data: dia } }),
    entregaDoDia(dia),
  ]);
  return {
    letivo: !ehFimDeSemana(dia) && registro?.letivo !== false,
    entrega: entrega
      ? { resumo: `${entrega.itemPrincipal.nome} + ${entrega.bebida.nome}`, status: entrega.status }
      : null,
  };
}

export const schemaNaoPrevisto = z.object({
  data,
  motivo: z.enum(["FERIADO_MUNICIPAL", "PONTO_FACULTATIVO", "SUSPENSAO_AULAS", "OUTRO"]),
  observacao: z.string().trim().max(120).optional(),
});

/**
 * Feriado nao previsto: um dia letivo (passado ou futuro) deixa de ser letivo. Uma entrega
 * planejada nesse dia e cancelada (removida); uma ja entregue impede o cadastro.
 * O contador de dias e a projecao de estoque sao recalculados na proxima leitura.
 */
export async function registrarFeriadoNaoPrevisto(
  entrada: unknown,
  usuarioId: string,
): Promise<Resultado> {
  const dados = schemaNaoPrevisto.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados inválidos." };
  const { data: dia, motivo } = dados.data;
  const observacao = dados.data.observacao || null;
  const rotulo = `${nomeDoDia(dia)} (${formatarDiaMes(dia)})`;

  const registro = await db.diaLetivo.findUnique({ where: { data: dia } });
  if (ehFimDeSemana(dia) || registro?.letivo === false) {
    return {
      ok: false,
      erro: `${rotulo.charAt(0).toUpperCase()}${rotulo.slice(1)} já não é dia letivo.`,
    };
  }
  const entrega = await entregaDoDia(dia);
  if (entrega?.status === "ENTREGUE") {
    return {
      ok: false,
      erro: `A entrega de ${rotulo} já foi feita. Desmarque a entrega antes de cadastrar o feriado.`,
    };
  }

  await db.$transaction(async (tx) => {
    await tx.diaLetivo.upsert({
      where: { data: dia },
      update: {
        letivo: false,
        tipo: "NAO_PREVISTO",
        motivo,
        observacao,
        tipoEntregaReposicao: null,
      },
      create: { data: dia, letivo: false, tipo: "NAO_PREVISTO", motivo, observacao },
    });
    if (entrega) await tx.entrega.delete({ where: { id: entrega.id } });
  });

  await registrarAuditoria("calendario_alterado", {
    usuarioId,
    alvo: dia,
    detalhes: {
      tipo: "NAO_PREVISTO",
      motivo,
      observacao,
      entregaCancelada: entrega ? `${entrega.itemPrincipal.nome} + ${entrega.bebida.nome}` : null,
    },
  });

  const partes = [`${MOTIVOS_NAO_PREVISTO[motivo]} cadastrado em ${formatarDiaMes(dia)}.`];
  if (entrega) partes.push("A entrega planejada foi cancelada.");
  const ano = await resumoDoAno();
  const aviso = ano ? avisoMeta(ano.resumo) : null;
  if (ano && aviso) partes.push(`${textoContador(ano.resumo)}.`, aviso);
  return { ok: true, mensagem: partes.join(" ") };
}

export const schemaReposicao = z.object({
  data,
  ativo: z.boolean(),
  tipoEntrega: z.enum(["LANCHE", "BISCOITO"]).optional(),
  observacao: z.string().trim().max(80).optional(),
});

/**
 * Sabado letivo de reposicao, com o tipo de entrega (lanche ou biscoito). Um sabado com
 * lanche entra na regra R4 da semana dele.
 */
export async function definirReposicao(entrada: unknown, usuarioId: string): Promise<Resultado> {
  const dados = schemaReposicao.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados inválidos." };
  const { data: dia, ativo, tipoEntrega } = dados.data;
  if (diaDaSemana(dia) !== 6) return { ok: false, erro: "Reposição é marcada em sábado." };
  if (ativo && !tipoEntrega)
    return { ok: false, erro: "Escolha se o sábado tem lanche ou biscoito." };

  const entrega = await db.entrega.findUnique({ where: { data: dia } });
  if (!ativo && entrega?.status === "ENTREGUE") {
    return { ok: false, erro: `A entrega de sábado (${formatarDiaMes(dia)}) já foi feita.` };
  }

  await db.$transaction(async (tx) => {
    if (ativo) {
      await tx.diaLetivo.upsert({
        where: { data: dia },
        update: {
          letivo: true,
          tipo: "REPOSICAO",
          tipoEntregaReposicao: tipoEntrega,
          observacao: dados.data.observacao || "Reposição",
        },
        create: {
          data: dia,
          letivo: true,
          tipo: "REPOSICAO",
          tipoEntregaReposicao: tipoEntrega,
          observacao: dados.data.observacao || "Reposição",
        },
      });
      // Trocar o tipo de entrega invalida o que estava planejado para o sabado.
      if (entrega && entrega.status !== "ENTREGUE") {
        await tx.entrega.delete({ where: { id: entrega.id } });
      }
    } else {
      await tx.diaLetivo.deleteMany({ where: { data: dia } });
      if (entrega) await tx.entrega.delete({ where: { id: entrega.id } });
    }
  });

  await registrarAuditoria("calendario_alterado", {
    usuarioId,
    alvo: dia,
    detalhes: { tipo: "REPOSICAO", ativo, tipoEntrega },
  });
  return {
    ok: true,
    mensagem: ativo
      ? `Sábado ${formatarDiaMes(dia)} marcado como reposição com ${tipoEntrega === "LANCHE" ? "lanche" : "biscoito"}.`
      : `Reposição de ${formatarDiaMes(dia)} removida.`,
  };
}
