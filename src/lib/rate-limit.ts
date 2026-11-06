import "server-only";
import { db } from "./db";

export const MAX_FALHAS = 5;
export const JANELA_MS = 15 * 60 * 1000;

/**
 * Bloqueia apos 5 falhas para a mesma combinacao e-mail + IP em 15 minutos.
 * Um login bem-sucedido zera a contagem.
 */
export async function estaBloqueado(
  email: string,
  ip: string,
  agora = new Date(),
): Promise<boolean> {
  const inicioJanela = new Date(agora.getTime() - JANELA_MS);
  const ultimoSucesso = await db.tentativaLogin.findFirst({
    where: { email, ip, sucesso: true, criadoEm: { gte: inicioJanela } },
    orderBy: { criadoEm: "desc" },
    select: { criadoEm: true },
  });
  const falhas = await db.tentativaLogin.count({
    where: {
      email,
      ip,
      sucesso: false,
      criadoEm: { gt: ultimoSucesso?.criadoEm ?? inicioJanela },
    },
  });
  return falhas >= MAX_FALHAS;
}

export async function registrarTentativa(email: string, ip: string, sucesso: boolean) {
  await db.tentativaLogin.create({ data: { email, ip, sucesso } });
}
