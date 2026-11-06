/** Titulo grande a esquerda com subtitulo; acoes a direita. */
export function CabecalhoPagina({
  titulo,
  subtitulo,
  acoes,
}: {
  titulo: string;
  subtitulo?: string;
  acoes?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-xl md:text-2xl">{titulo}</h1>
        {subtitulo && (
          <p className="mt-1 text-base text-secondary first-letter:uppercase">{subtitulo}</p>
        )}
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </header>
  );
}
