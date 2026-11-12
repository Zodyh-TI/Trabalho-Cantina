import { cn } from "@/lib/cn";

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const primeira = partes[0][0];
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : (partes[0][1] ?? "");
  return `${primeira}${ultima}`.toUpperCase();
}

/** Avatar circular com as iniciais do usuario. */
export function Avatar({ nome, className }: { nome: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-pill bg-solido text-sm font-semibold text-sobre-solido",
        className,
      )}
    >
      {iniciais(nome)}
    </span>
  );
}

type TomBadge = "neutro" | "sucesso" | "perigo" | "destaque";

const TONS: Record<TomBadge, string> = {
  neutro: "bg-tinta/8 text-secondary",
  sucesso: "bg-success/18 text-success-text",
  perigo: "bg-danger/18 text-danger-text",
  destaque: "bg-accent/22 text-accent-text",
};

/** Etiqueta curta de estado. Vermelho e verde apenas para estado. */
export function Badge({
  tom = "neutro",
  children,
  className,
}: {
  tom?: TomBadge;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-pill px-2.5 text-xs font-medium whitespace-nowrap",
        TONS[tom],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Estado vazio: uma frase objetiva e uma acao. */
export function EstadoVazio({ frase, acao }: { frase: string; acao?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <p className="text-base text-secondary">{frase}</p>
      {acao}
    </div>
  );
}
