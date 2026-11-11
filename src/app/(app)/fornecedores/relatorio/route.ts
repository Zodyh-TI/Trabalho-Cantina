import { hojeNaEscola, somarDias } from "@/domain/datas";
import { resumirPeriodo, ultimos7Dias } from "@/domain/fornecedores";
import { ehLetivo } from "@/domain/menu-rules";
import { registrarAuditoria } from "@/lib/auditoria";
import { carregarCalendario, entregasEntre } from "@/server/consultas";
import { comprasEntre } from "@/server/fornecedores-service";
import { gerarRelatorioPdf } from "@/server/relatorio-pdf";
import { sessaoAtual } from "@/server/sessao-atual";

/**
 * GET /fornecedores/relatorio: PDF dos ultimos 7 dias (hoje inclusive), para enviar
 * a um superior. O proxy ja exige sessao; aqui ela e conferida de novo.
 */
export async function GET() {
  const sessao = await sessaoAtual();
  if (!sessao || sessao.usuario.deveTrocarSenha) {
    return new Response("Não autorizado.", { status: 401 });
  }

  const hoje = hojeNaEscola();
  const { inicio, fim } = ultimos7Dias(hoje);
  const inicioAnterior = somarDias(inicio, -7);
  const fimAnterior = somarDias(inicio, -1);

  const [compras, anteriores, entregas, calendario] = await Promise.all([
    comprasEntre(inicio, fim),
    comprasEntre(inicioAnterior, fimAnterior),
    entregasEntre(inicio, fim),
    carregarCalendario(inicio, fim),
  ]);

  let letivos = 0;
  for (let d = inicio; d <= fim; d = somarDias(d, 1)) if (ehLetivo(d, calendario)) letivos += 1;

  const pdf = await gerarRelatorioPdf({
    resumo: resumirPeriodo(compras, inicio, fim),
    anterior: resumirPeriodo(anteriores, inicioAnterior, fimAnterior),
    compras,
    entregas: {
      realizadas: entregas.filter((e) => e.status === "ENTREGUE").length,
      canceladas: entregas.filter((e) => e.status === "CANCELADA").length,
      letivos,
    },
    geradoPor: sessao.usuario.nome,
    geradoEm: new Date(),
  });

  await registrarAuditoria("relatorio_gerado", {
    usuarioId: sessao.usuario.id,
    detalhes: { inicio, fim },
  });

  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="relatorio-fornecedores-${inicio}-a-${fim}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
