"use client";

import { Button } from "@/components/ui/Button";

/** Erro inesperado: mensagem generica; o detalhe fica apenas no log do servidor. */
export default function Erro({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <section className="glass w-full max-w-sm rounded-panel p-8">
        <h1 className="text-xl">Não foi possível carregar</h1>
        <p className="mt-2 text-base text-secondary">Tente de novo em alguns instantes.</p>
        <Button variante="primario" className="mt-6" onClick={reset}>
          Tentar de novo
        </Button>
      </section>
    </main>
  );
}
