import Link from "next/link";

export const metadata = { title: "Página não encontrada" };

export default function NaoEncontrada() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <section className="glass w-full max-w-sm rounded-panel p-8">
        <h1 className="text-xl">Página não encontrada</h1>
        <p className="mt-2 text-base text-secondary">O endereço não existe ou foi movido.</p>
        <Link
          href="/painel"
          className="pressable focus-ring mt-6 inline-flex h-10 items-center rounded-pill bg-accent-fill px-4 text-base font-medium text-white hover:bg-accent-fill-hover"
        >
          Ir para o painel
        </Link>
      </section>
    </main>
  );
}
