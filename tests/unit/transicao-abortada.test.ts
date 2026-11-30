import { describe, expect, it } from "vitest";
import { ehTransicaoAbortada } from "@/lib/transicao-abortada";

const erro = (name: string, message: string) => Object.assign(new Error(message), { name });

describe("ehTransicaoAbortada", () => {
  it("reconhece os cancelamentos de View Transition do navegador", () => {
    expect(
      ehTransicaoAbortada(
        erro(
          "InvalidStateError",
          "Transition was aborted because of invalid state. Viewport size changed",
        ),
      ),
    ).toBe(true);
    expect(
      ehTransicaoAbortada(
        erro("InvalidStateError", "Transition was aborted because of invalid state"),
      ),
    ).toBe(true);
    expect(
      ehTransicaoAbortada(
        erro("InvalidStateError", "Skipping view transition because viewport size changed."),
      ),
    ).toBe(true);
    expect(ehTransicaoAbortada(erro("AbortError", "Transition was skipped"))).toBe(true);
  });

  it("nao esconde erros de verdade", () => {
    expect(ehTransicaoAbortada(erro("TypeError", "Transition was aborted"))).toBe(false);
    expect(
      ehTransicaoAbortada(erro("InvalidStateError", "The object is in an invalid state.")),
    ).toBe(false);
    expect(ehTransicaoAbortada(new Error("Falha ao salvar"))).toBe(false);
    expect(ehTransicaoAbortada(null)).toBe(false);
    expect(ehTransicaoAbortada("Transition was aborted")).toBe(false);
  });
});
