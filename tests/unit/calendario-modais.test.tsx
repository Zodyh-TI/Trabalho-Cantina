// @vitest-environment jsdom
// Abre e fecha os modais do calendario em sequencia e falha em qualquer aviso de key.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));
vi.mock("@/server/actions/negocio", () => ({
  definirDiaAcao: vi.fn(async () => ({ ok: true })),
  definirReposicaoAcao: vi.fn(async () => ({ ok: true })),
  previaDiaAcao: vi.fn(async () => ({ letivo: true, entrega: null })),
  registrarFeriadoNaoPrevistoAcao: vi.fn(async () => ({ ok: true })),
}));

import { CalendarioMes } from "@/components/features/CalendarioMes";
import { ToastProvider } from "@/components/ui/Toast";

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.matchMedia ??= ((q: string) => ({
    matches: false,
    media: q,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function avisosDeKey(spy: ReturnType<typeof vi.spyOn>): string[] {
  return spy.mock.calls
    .map((c: unknown[]) => c.map(String).join(" "))
    .filter((t: string) => /same key|unique "key"|key prop/i.test(t));
}

async function fecharDialogo() {
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  // Espera a animacao de saida (150ms) terminar.
  await act(() => new Promise((r) => setTimeout(r, 250)));
}

describe("CalendarioMes", () => {
  it("abre e fecha os modais sem aviso de key duplicada e reinicia o formulario", async () => {
    const erros = vi.spyOn(console, "error");
    const avisos = vi.spyOn(console, "warn");

    render(
      <ToastProvider>
        <CalendarioMes
          ano={2026}
          mes={11}
          hoje="2026-11-17"
          registros={[]}
          entregas={[]}
          podeEditar
          anoLetivo={{
            inicio: "2026-02-02",
            fim: "2026-12-18",
            resumo: {
              meta: 200,
              planejados: 197,
              cumpridos: 180,
              restantes: 17,
              faltamParaMeta: 3,
            },
          }}
        />
      </ToastProvider>,
    );

    for (let i = 0; i < 2; i++) {
      // Feriado nao previsto: abre, altera a observacao, fecha.
      fireEvent.click(screen.getByRole("button", { name: "Cadastrar feriado não previsto" }));
      const obs = await screen.findByLabelText("Observação");
      expect((obs as HTMLInputElement).value).toBe("");
      fireEvent.change(obs, { target: { value: "rascunho" } });
      await fecharDialogo();

      // Dia util.
      fireEvent.click(screen.getByTestId("dia-2026-11-18"));
      await screen.findByRole("dialog");
      await fecharDialogo();

      // Sabado (reposicao).
      fireEvent.click(screen.getByTestId("dia-2026-11-21"));
      expect(await screen.findByRole("dialog", { name: "Sábado, 21/11/2026" })).toBeTruthy();
      await fecharDialogo();
    }

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(avisosDeKey(erros)).toEqual([]);
    expect(avisosDeKey(avisos)).toEqual([]);
  });
});
