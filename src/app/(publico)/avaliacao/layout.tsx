/** Layout proprio da avaliacao publica: sem barra, sem dock e sem links do sistema interno. */
export default function LayoutAvaliacao({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">{children}</div>
    </main>
  );
}
