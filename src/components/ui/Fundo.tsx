/**
 * Fundo da aplicacao (v3): quatro campos de luz suaves que derivam devagar sobre a base,
 * com granulacao fina por cima. Azul (destaque), azul profundo, areia e verde-agua, em
 * saturacao baixa para o texto sobre o vidro manter contraste AA nos dois temas. Cores
 * por token (`--fundo-luz-*`, claro e escuro). So `transform` anima, em ciclos de 45 a
 * 67 s; com `prefers-reduced-motion` fica parado. O Liquid Glass refrata essas luzes nas
 * bordas, entao a barra, o dock e os cards ganham movimento sem animar o vidro.
 * Componente de servidor: nao depende de JavaScript para aparecer.
 */
export function Fundo() {
  return (
    <div
      aria-hidden
      data-testid="fundo"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-fundo-base"
    >
      <div className="fundo-luzes">
        <span className="fundo-luz fundo-luz-1" />
        <span className="fundo-luz fundo-luz-2" />
        <span className="fundo-luz fundo-luz-3" />
        <span className="fundo-luz fundo-luz-4" />
      </div>
      <div className="fundo-grao" />
      <div className="absolute inset-0" style={{ background: "var(--fundo-sobreposicao)" }} />
    </div>
  );
}
