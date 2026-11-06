import { cn } from "@/lib/cn";

type Superficie = "vidro" | "forte";

export interface GlassPanelProps extends React.HTMLAttributes<HTMLElement> {
  /** "vidro" para o chrome; "forte" (quase opaco) para tabelas, formularios e o planejador. */
  superficie?: Superficie;
  raio?: "panel" | "card";
  as?: "div" | "section" | "article" | "aside" | "header" | "nav";
}

export function GlassPanel({
  superficie = "vidro",
  raio = "panel",
  as: Tag = "div",
  className,
  ...props
}: GlassPanelProps) {
  return (
    <Tag
      className={cn(
        superficie === "vidro" ? "glass" : "surface-strong",
        raio === "panel" ? "rounded-panel" : "rounded-card",
        className,
      )}
      {...props}
    />
  );
}

/** Cabecalho padrao de painel: titulo curto e legenda opcional. */
export function CabecalhoPainel({
  titulo,
  legenda,
  acao,
  id,
}: {
  titulo: string;
  legenda?: string;
  acao?: React.ReactNode;
  id?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h2 id={id} className="text-md text-primary">
          {titulo}
        </h2>
        {legenda && <p className="mt-0.5 text-sm text-secondary">{legenda}</p>}
      </div>
      {acao}
    </div>
  );
}
