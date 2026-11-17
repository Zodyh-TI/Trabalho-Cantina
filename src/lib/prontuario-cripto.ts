// Hash e cifra do prontuario. Sem "server-only" para o seed (tsx) poder usar as mesmas
// funcoes; os segredos sempre vem do ambiente do servidor, nunca do cliente.
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

const VERSAO = "v1";

export interface SegredosProntuario {
  /** PRONTUARIO_PEPPER: segredo do HMAC (so para a regra de unicidade). */
  pepper: string;
  /** PRONTUARIO_KEY: 32 bytes em base64 para AES-256-GCM. */
  chave: string;
}

export class SegredoAusente extends Error {
  constructor(nome: string) {
    super(`${nome} nao definida no ambiente.`);
    this.name = "SegredoAusente";
  }
}

/** Le os segredos de um objeto de ambiente; erro claro quando faltam. */
export function segredosDoAmbiente(
  fonte: Record<string, string | undefined> = process.env,
): SegredosProntuario {
  const pepper = fonte.PRONTUARIO_PEPPER;
  const chave = fonte.PRONTUARIO_KEY;
  if (!pepper) throw new SegredoAusente("PRONTUARIO_PEPPER");
  if (!chave) throw new SegredoAusente("PRONTUARIO_KEY");
  return { pepper, chave };
}

/** A chave decodifica para exatamente 32 bytes? */
export function chaveValida(chave: string): boolean {
  try {
    return Buffer.from(chave, "base64").length === 32;
  } catch {
    return false;
  }
}

function bytesDaChave(chave: string): Buffer {
  const bytes = Buffer.from(chave, "base64");
  if (bytes.length !== 32) throw new Error("PRONTUARIO_KEY precisa ter 32 bytes em base64.");
  return bytes;
}

/** HMAC-SHA256 do prontuario normalizado, em hex. Igual para o mesmo prontuario. */
export function hashProntuario(prontuario: string, s: SegredosProntuario): string {
  return createHmac("sha256", s.pepper).update(`prontuario|${prontuario}`).digest("hex");
}

/** AES-256-GCM com IV aleatorio: "v1.<iv>.<tag>.<cifra>" em base64url. */
export function cifrarProntuario(prontuario: string, s: SegredosProntuario): string {
  const iv = randomBytes(12);
  const cifra = createCipheriv("aes-256-gcm", bytesDaChave(s.chave), iv);
  const dados = Buffer.concat([cifra.update(prontuario, "utf8"), cifra.final()]);
  const tag = cifra.getAuthTag();
  return [VERSAO, iv, tag, dados]
    .map((p) => (typeof p === "string" ? p : p.toString("base64url")))
    .join(".");
}

/** Decifra; null quando o texto foi alterado ou a chave nao confere. */
export function decifrarProntuario(texto: string, s: SegredosProntuario): string | null {
  const [versao, iv, tag, dados] = texto.split(".");
  if (versao !== VERSAO || !iv || !tag || !dados) return null;
  try {
    const decifra = createDecipheriv(
      "aes-256-gcm",
      bytesDaChave(s.chave),
      Buffer.from(iv, "base64url"),
    );
    decifra.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([
      decifra.update(Buffer.from(dados, "base64url")),
      decifra.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}
