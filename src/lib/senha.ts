// Hash de senha com Argon2id. Sem leitura de ambiente: quem chama passa o pepper.

import { hash, verify } from "@node-rs/argon2";

/** Parametros minimos da OWASP para Argon2id: 19 MiB, 2 iteracoes, paralelismo 1. */
export const PARAMETROS_ARGON2 = {
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

function opcoes(pepper?: string) {
  return {
    ...PARAMETROS_ARGON2,
    // Argon2id e o algoritmo padrao da biblioteca; o pepper entra como "secret" do Argon2.
    ...(pepper ? { secret: new TextEncoder().encode(pepper) } : {}),
  };
}

export function gerarHashSenha(senha: string, pepper?: string): Promise<string> {
  return hash(senha.normalize("NFKC"), opcoes(pepper));
}

export async function conferirSenha(
  hashArmazenado: string,
  senha: string,
  pepper?: string,
): Promise<boolean> {
  try {
    return await verify(hashArmazenado, senha.normalize("NFKC"), opcoes(pepper));
  } catch {
    return false;
  }
}

const SENHAS_COMUNS = new Set([
  "12345678",
  "123456789",
  "1234567890",
  "12341234",
  "87654321",
  "11111111",
  "00000000",
  "password",
  "password1",
  "senha123",
  "senha1234",
  "senhasenha",
  "qwerty123",
  "qwertyuiop",
  "abc12345",
  "abcd1234",
  "iloveyou",
  "admin123",
  "administrador",
  "mudar123",
  "mudarsenha",
  "trocar123",
  "brasil123",
  "flamengo",
  "corinthians",
  "palmeiras",
  "saopaulo",
  "escola123",
  "merenda123",
  "lanche123",
  "aaaaaaaa",
  "asdfghjk",
  "1q2w3e4r",
  "q1w2e3r4",
  "zaq12wsx",
  "welcome1",
  "sunshine",
  "princess",
  "football",
  "baseball",
  "dragon123",
  "monkey123",
  "letmein1",
  "master123",
  "superman",
  "batman123",
  "123qwe123",
  "a1b2c3d4",
  "102030405060",
]);

/** Politica para senhas novas: minimo 8 caracteres e fora da lista de senhas comuns. */
export function problemaNaSenhaNova(senha: string): string | null {
  if (senha.length < 8) return "A senha precisa ter pelo menos 8 caracteres.";
  if (senha.length > 128) return "A senha pode ter no máximo 128 caracteres.";
  if (SENHAS_COMUNS.has(senha.toLowerCase())) return "Essa senha é muito comum. Escolha outra.";
  if (/^(.)\1+$/.test(senha)) return "Essa senha é muito fácil de adivinhar. Escolha outra.";
  return null;
}
