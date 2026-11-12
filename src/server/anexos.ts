import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

/** Fotos de ocorrencias ficam fora da pasta publica; so a rota autenticada as serve. */
export const PASTA_ANEXOS = path.join(process.cwd(), "armazenamento", "ocorrencias");
export const MAX_FOTOS = 3;
export const MAX_BYTES = 5 * 1024 * 1024;

export type TipoImagem = "image/jpeg" | "image/png" | "image/webp";

/** Tipo real pelo conteudo (assinatura do arquivo), nunca pelo nome ou pelo navegador. */
export function tipoPeloConteudo(b: Uint8Array): TipoImagem | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (
    b.length >= 8 &&
    b[0] === 0x89 &&
    b[1] === 0x50 &&
    b[2] === 0x4e &&
    b[3] === 0x47 &&
    b[4] === 0x0d &&
    b[5] === 0x0a &&
    b[6] === 0x1a &&
    b[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    b.length >= 12 &&
    String.fromCharCode(...b.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...b.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export interface FotoSalva {
  caminho: string;
  miniatura: string;
  mime: "image/webp";
  tamanho: number;
}

/**
 * Valida e grava uma foto: tipo pelo conteudo, ate 5 MB, reencodada em WebP (o que remove
 * EXIF e qualquer outro metadado, como localizacao) e com miniatura de 320px.
 */
export async function salvarFoto(
  ocorrenciaId: string,
  arquivo: File,
): Promise<FotoSalva | { erro: string }> {
  if (arquivo.size > MAX_BYTES) return { erro: `${arquivo.name || "Foto"} passa de 5 MB.` };
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (!tipoPeloConteudo(bytes)) return { erro: "Envie fotos JPEG, PNG ou WebP." };
  let foto: Buffer;
  let mini: Buffer;
  try {
    // rotate() aplica a orientacao do EXIF antes de descarta-lo.
    const base = sharp(bytes, { limitInputPixels: 40_000_000 }).rotate();
    foto = await base
      .clone()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();
    mini = await base
      .clone()
      .resize({ width: 320, height: 320, fit: "cover" })
      .webp({ quality: 70 })
      .toBuffer();
  } catch {
    return { erro: "Não foi possível ler a imagem." };
  }
  const pasta = path.join(PASTA_ANEXOS, ocorrenciaId);
  await mkdir(pasta, { recursive: true });
  const nome = randomUUID();
  await writeFile(path.join(pasta, `${nome}.webp`), foto);
  await writeFile(path.join(pasta, `${nome}-mini.webp`), mini);
  return {
    caminho: `${ocorrenciaId}/${nome}.webp`,
    miniatura: `${ocorrenciaId}/${nome}-mini.webp`,
    mime: "image/webp",
    tamanho: foto.length,
  };
}

/** Le um anexo pelo caminho relativo gravado no banco, sem sair da pasta de anexos. */
export async function lerAnexo(relativo: string): Promise<Buffer | null> {
  const alvo = path.resolve(PASTA_ANEXOS, relativo);
  if (!alvo.startsWith(path.resolve(PASTA_ANEXOS) + path.sep)) return null;
  try {
    return await readFile(alvo);
  } catch {
    return null;
  }
}
