import "server-only";
import { db } from "./db";

/** Falhas seguidas para a mesma combinacao e-mail + IP antes do bloqueio. */
export const MAX_FALHAS = 5;
/** Falhas de um mesmo IP, somando todos os e-mails (contra tentativa em massa). */
export const MAX_FALHAS_IP = 20;
/**
 * Falhas na mesma conta somando todos os IPs. Barra a forca bruta distribuida (ou com
 * IP forjado), que o limite por e-mail + IP sozinho nao pega.
 */
export const MAX_FALHAS_CONTA = 10;
export const JANELA_MS = 15 * 60 * 1000;

/**
 * Momento em que a tentativa volta a ser aceita, ou null se nao ha bloqueio.
 *
 * - 5 falhas para o mesmo e-mail + IP em 15 minutos bloqueiam essa combinacao. Um
 *   login bem-sucedido zera a contagem.
 * - 20 falhas do mesmo IP em 15 minutos, em qualquer e-mail, bloqueiam o IP.
 * - 10 falhas na mesma conta em 15 minutos, de qualquer IP, bloqueiam a conta (um login
 *   bem-sucedido, de qualquer IP, zera essa contagem).
 *
 * A janela desliza: o bloqueio termina quando a falha mais antiga das que o
 * causaram sai da janela. Tentativas feitas durante o bloqueio nao sao gravadas,
 * entao insistir nao estende a espera.
 */
export async function liberadoEm(
  email: string,
  ip: string,
  agora = new Date(),
): Promise<Date | null> {
  const inicioJanela = new Date(agora.getTime() - JANELA_MS);
  const ultimoSucesso = await db.tentativaLogin.findFirst({
    where: { email, ip, sucesso: true, criadoEm: { gte: inicioJanela } },
    orderBy: { criadoEm: "desc" },
    select: { criadoEm: true },
  });

  const ultimoSucessoConta = await db.tentativaLogin.findFirst({
    where: { email, sucesso: true, criadoEm: { gte: inicioJanela } },
    orderBy: { criadoEm: "desc" },
    select: { criadoEm: true },
  });

  const [porConta, porIp, porContaTodosIps] = await Promise.all([
    db.tentativaLogin.findMany({
      where: {
        email,
        ip,
        sucesso: false,
        criadoEm: { gt: ultimoSucesso?.criadoEm ?? inicioJanela },
      },
      orderBy: { criadoEm: "desc" },
      take: MAX_FALHAS,
      select: { criadoEm: true },
    }),
    db.tentativaLogin.findMany({
      where: { ip, sucesso: false, criadoEm: { gt: inicioJanela } },
      orderBy: { criadoEm: "desc" },
      take: MAX_FALHAS_IP,
      select: { criadoEm: true },
    }),
    db.tentativaLogin.findMany({
      where: {
        email,
        sucesso: false,
        criadoEm: { gt: ultimoSucessoConta?.criadoEm ?? inicioJanela },
      },
      orderBy: { criadoEm: "desc" },
      take: MAX_FALHAS_CONTA,
      select: { criadoEm: true },
    }),
  ]);

  const fins = [
    porConta.length >= MAX_FALHAS ? porConta[MAX_FALHAS - 1].criadoEm.getTime() + JANELA_MS : 0,
    porIp.length >= MAX_FALHAS_IP ? porIp[MAX_FALHAS_IP - 1].criadoEm.getTime() + JANELA_MS : 0,
    porContaTodosIps.length >= MAX_FALHAS_CONTA
      ? porContaTodosIps[MAX_FALHAS_CONTA - 1].criadoEm.getTime() + JANELA_MS
      : 0,
  ];
  const fim = Math.max(...fins);
  return fim > agora.getTime() ? new Date(fim) : null;
}

export async function estaBloqueado(
  email: string,
  ip: string,
  agora = new Date(),
): Promise<boolean> {
  return (await liberadoEm(email, ip, agora)) !== null;
}

export async function registrarTentativa(email: string, ip: string, sucesso: boolean) {
  await db.tentativaLogin.create({ data: { email, ip, sucesso } });
}
