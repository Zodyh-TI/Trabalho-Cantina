import { db } from "@/lib/db";
import { lerAnexo } from "@/server/anexos";
import { sessaoAtual } from "@/server/sessao-atual";

/** GET /api/anexos/:id[?mini=1] — foto de ocorrencia, so para usuarios logados. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await sessaoAtual();
  if (!sessao || sessao.usuario.deveTrocarSenha) {
    return new Response("Não autorizado.", { status: 401 });
  }
  const { id } = await params;
  const anexo = await db.anexoOcorrencia.findUnique({ where: { id } });
  if (!anexo) return new Response("Não encontrado.", { status: 404 });
  const mini = new URL(request.url).searchParams.get("mini") === "1";
  const arquivo = await lerAnexo(mini ? anexo.miniatura : anexo.caminho);
  if (!arquivo) return new Response("Não encontrado.", { status: 404 });
  return new Response(new Uint8Array(arquivo), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
