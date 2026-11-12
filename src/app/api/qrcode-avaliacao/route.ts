import QRCode from "qrcode";
import { env } from "@/lib/env";
import { sessaoAtual } from "@/server/sessao-atual";

/** GET /api/qrcode-avaliacao — PNG do QR code da pagina publica /avaliacao (so admin). */
export async function GET(request: Request) {
  const sessao = await sessaoAtual();
  if (!sessao || sessao.usuario.papel !== "ADMIN") {
    return new Response("Não autorizado.", { status: 401 });
  }
  const origem = env().APP_ORIGIN ?? new URL(request.url).origin;
  const png = await QRCode.toBuffer(`${origem}/avaliacao`, { width: 1024, margin: 2 });
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": 'attachment; filename="qrcode-avaliacao.png"',
      "Cache-Control": "private, no-store",
    },
  });
}
