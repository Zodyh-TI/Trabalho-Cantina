/**
 * Violacao de indice unico (Prisma P2002). Acontece quando duas requisicoes simultaneas
 * (clique duplo, duas abas) passam pela checagem "ja existe?" antes de qualquer uma
 * gravar: o banco decide e a perdedora deve receber a mesma mensagem da checagem.
 */
export function ehViolacaoDeUnicidade(erro: unknown): boolean {
  return (
    typeof erro === "object" &&
    erro !== null &&
    "code" in erro &&
    (erro as { code?: unknown }).code === "P2002"
  );
}
