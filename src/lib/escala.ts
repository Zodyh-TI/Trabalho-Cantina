// Escala do eixo Y dos graficos (tela e testes).

/**
 * Escala do eixo Y com marcas em valores redondos (1, 2, 2,5, 5 x 10^n), ate 6
 * marcas. Com `inteiros`, o passo nunca e fracionario: cada marca e um valor que
 * os dados podem ter de fato.
 */
export function escalaY(maximo: number, inteiros: boolean): { teto: number; marcas: number[] } {
  const bruto = Math.max(maximo, inteiros ? 1 : Number.EPSILON) / 5;
  const base = 10 ** Math.floor(Math.log10(bruto));
  const fatores = inteiros && base < 10 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  const passo = Math.max(
    inteiros ? 1 : 0,
    fatores.map((f) => f * base).find((v) => v >= bruto)!,
  );
  const teto = Math.ceil(maximo / passo) * passo || passo;
  const marcas: number[] = [];
  for (let v = 0; v <= teto + passo / 2; v += passo) marcas.push(v);
  return { teto, marcas };
}
