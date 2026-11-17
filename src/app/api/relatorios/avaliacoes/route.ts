import sharp from "sharp";
import { registrarAuditoria } from "@/lib/auditoria";
import { db } from "@/lib/db";
import { lerAnexo } from "@/server/anexos";
import { carregarConfiguracao } from "@/server/consultas";
import { lerFiltro, listarOcorrencias } from "@/server/ocorrencias-service";
import { gerarPdfAvaliacoes } from "@/server/relatorio-avaliacoes";
import { sessaoAtual } from "@/server/sessao-atual";

/**
 * GET /api/relatorios/avaliacoes?de=...&ate=...[&origem=&item=&comentarios=1&equipe=1&fotos=0]
 * Relatorio em PDF das avaliacoes (e ocorrencias da equipe) do periodo. O proxy ja exige
 * sessao; aqui ela e conferida de novo. Avaliacoes ocultas ficam de fora.
 */
export async function GET(request: Request) {
  const sessao = await sessaoAtual();
  if (!sessao || sessao.usuario.deveTrocarSenha) {
    return new Response("Não autorizado.", { status: 401 });
  }
  const p = Object.fromEntries(new URL(request.url).searchParams.entries());
  const filtro = lerFiltro(p);
  const incluirComentarios = p.comentarios !== "0";
  const incluirEquipe = p.equipe !== "0";
  const incluirFotos = p.fotos === "1";
  // Prontuarios: so admin pode pedir, e mesmo assim saem mascarados (listagem "OPERADOR").
  const incluirProntuarios = p.prontuarios === "1" && sessao.usuario.papel === "ADMIN";

  const [lista, config] = await Promise.all([
    listarOcorrencias({ ...filtro, origem: "TODAS" }, false),
    carregarConfiguracao(),
  ]);
  const avaliacoes = filtro.origem === "EQUIPE" ? [] : lista.filter((o) => o.origem === "ALUNO");
  const equipe =
    filtro.origem === "ALUNO" || !incluirEquipe ? [] : lista.filter((o) => o.origem === "EQUIPE");

  // Fotos so quando pedidas: miniaturas reconvertidas em JPEG pequeno (PDF leve).
  const fotos: Record<string, Buffer[]> = {};
  if (incluirFotos) {
    const anexos = await db.anexoOcorrencia.findMany({
      where: { ocorrenciaId: { in: equipe.map((o) => o.id) } },
    });
    for (const a of anexos) {
      const bruto = await lerAnexo(a.miniatura);
      if (!bruto) continue;
      const jpeg = await sharp(bruto).jpeg({ quality: 60 }).toBuffer();
      fotos[a.ocorrenciaId] = [...(fotos[a.ocorrenciaId] ?? []), jpeg];
    }
  }

  const pdf = await gerarPdfAvaliacoes({
    escola: config.nomeEscola,
    de: filtro.de,
    ate: filtro.ate,
    geradoEm: new Date(),
    geradoPor: sessao.usuario.nome,
    avaliacoes,
    equipe,
    incluirComentarios,
    incluirEquipe,
    incluirProntuarios,
    fotos,
  });
  await registrarAuditoria("relatorio_gerado", {
    usuarioId: sessao.usuario.id,
    alvo: "avaliacoes",
    detalhes: {
      ...filtro,
      incluirComentarios,
      incluirEquipe,
      incluirFotos,
      incluirProntuarios,
      bytes: pdf.length,
    },
  });
  const nome = `relatorio-avaliacoes-${filtro.de}_a_${filtro.ate}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nome}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
