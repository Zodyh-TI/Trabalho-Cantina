import { Skeleton } from "@/components/ui/Skeleton";

/** Carregamento entre paginas: skeletons no formato do conteudo, nunca spinner de pagina. */
export default function Carregando() {
  return (
    <div aria-busy="true" aria-label="Carregando">
      <div className="mb-6 flex flex-col gap-2">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-4 w-48" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[148px] rounded-card" />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Skeleton className="h-80 rounded-panel lg:col-span-2" />
        <Skeleton className="h-80 rounded-panel" />
      </div>
    </div>
  );
}
