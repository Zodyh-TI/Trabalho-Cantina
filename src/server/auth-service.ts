import "server-only";
import { apagarProntuariosAntigos } from "./prontuarios-service";
import { verificarContraHashFicticio, verificarSenha } from "@/lib/auth";
import { registrarAuditoria } from "@/lib/auditoria";
import { db } from "@/lib/db";
import { liberadoEm, registrarTentativa } from "@/lib/rate-limit";
import { criarSessao } from "@/lib/session";

export type ResultadoLogin =
  | { ok: true; token: string; expiraEm: Date; usuario: { id: string; nome: string } }
  | { ok: false; motivo: "credenciais" }
  | { ok: false; motivo: "bloqueado"; liberaEm: Date };

export async function tentarLogin(entrada: {
  email: string;
  senha: string;
  ip: string;
  userAgent?: string;
}): Promise<ResultadoLogin> {
  const email = entrada.email.trim().toLowerCase();
  const { ip } = entrada;

  const bloqueio = await liberadoEm(email, ip);
  if (bloqueio) {
    await registrarAuditoria("login_bloqueado", { detalhes: { ip } });
    return { ok: false, motivo: "bloqueado", liberaEm: bloqueio };
  }

  const usuario = await db.usuario.findUnique({
    where: { email },
    select: { id: true, nome: true, senhaHash: true, ativo: true, papel: true },
  });

  const senhaConfere = usuario
    ? await verificarSenha(usuario.senhaHash, entrada.senha)
    : await verificarContraHashFicticio(entrada.senha);

  // Usuario desativado recebe a mesma resposta generica de credenciais erradas.
  if (!usuario || !senhaConfere || !usuario.ativo) {
    await registrarTentativa(email, ip, false);
    await registrarAuditoria("falha_login", { usuarioId: usuario?.id, detalhes: { ip } });
    // A falha que atinge o limite ja devolve o tempo de espera.
    const agoraBloqueado = await liberadoEm(email, ip);
    if (agoraBloqueado) return { ok: false, motivo: "bloqueado", liberaEm: agoraBloqueado };
    return { ok: false, motivo: "credenciais" };
  }

  await registrarTentativa(email, ip, true);
  await db.usuario.update({ where: { id: usuario.id }, data: { ultimoAcessoEm: new Date() } });
  const { token, expiraEm } = await criarSessao(usuario.id, { ip, userAgent: entrada.userAgent });
  await registrarAuditoria("login", { usuarioId: usuario.id, detalhes: { ip } });
  // Retencao (LGPD): no login do admin, apaga prontuarios cifrados com mais de 1 ano.
  if (usuario.papel === "ADMIN") {
    await apagarProntuariosAntigos().catch(() => {
      console.error("[retencao] falha ao apagar prontuarios antigos");
    });
  }
  return { ok: true, token, expiraEm, usuario: { id: usuario.id, nome: usuario.nome } };
}
