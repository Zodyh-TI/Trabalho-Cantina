/**
 * O navegador cancela uma View Transition quando a tela muda de tamanho no meio dela
 * (teclado do celular abrindo ou fechando, rotacao, janela redimensionada). Nada quebra:
 * a pagina nova aparece sem a animacao. O React ja ignora esse cancelamento, mas compara
 * a mensagem exata, e o Chromium atual acrescentou um sufixo
 * ("Transition was aborted because of invalid state. Viewport size changed"), entao o
 * erro escapava como excecao global e sujava o console (regra v3: console limpo).
 */
export function ehTransicaoAbortada(erro: unknown): boolean {
  if (typeof erro !== "object" || erro === null) return false;
  const { name, message } = erro as { name?: unknown; message?: unknown };
  if (name !== "InvalidStateError" && name !== "AbortError") return false;
  return (
    typeof message === "string" &&
    /transition was (aborted|skipped)|skipping view transition|view transition was skipped/i.test(
      message,
    )
  );
}
