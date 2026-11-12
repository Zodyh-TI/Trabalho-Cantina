import { cn } from "@/lib/cn";
import { LiquidGlass } from "@/components/ui/LiquidGlass";

/** Micro linha de tendencia. */
export function Sparkline({ serie, className }: { serie: number[]; className?: string }) {
  if (serie.length < 2) return null;
  const largura = 72;
  const altura = 24;
  const max = Math.max(...serie, 1);
  const min = Math.min(...serie, 0);
  const passo = largura / (serie.length - 1);
  const y = (v: number) => altura - 2 - ((v - min) / (max - min || 1)) * (altura - 4);
  const pontos = serie.map((v, i) => `${(i * passo).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg
      viewBox={`0 0 ${largura} ${altura}`}
      width={largura}
      height={altura}
      aria-hidden
      className={cn("shrink-0 overflow-visible", className)}
    >
      <polyline
        points={pontos}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.55}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={(serie.length - 1) * passo}
        cy={y(serie[serie.length - 1])}
        r={2}
        fill="currentColor"
      />
    </svg>
  );
}

export interface MetricCardProps {
  titulo: string;
  icone: React.ReactNode;
  indice: number;
  tendencia?: number[];
  children: React.ReactNode;
  rodape?: React.ReactNode;
}

/**
 * Card de metrica em vidro, renderizado no servidor. Entra em cascata de 40ms por CSS,
 * desde o primeiro quadro e sem custo de hidratacao.
 */
export function MetricCard({
  titulo,
  icone,
  indice,
  tendencia,
  children,
  rodape,
}: MetricCardProps) {
  return (
    <LiquidGlass
      as="article"
      variant="regular"
      className="entrada flex min-h-[148px] flex-col rounded-card p-4"
      style={{ animationDelay: `${indice * 40}ms` }}
    >
      <div className="flex items-center justify-between">
        <span className="inline-flex size-8 items-center justify-center rounded-pill bg-tinta/10 text-primary">
          {icone}
        </span>
        {tendencia && <Sparkline serie={tendencia} className="text-primary" />}
      </div>
      <h2 className="mt-3 text-sm font-medium text-secondary">{titulo}</h2>
      <div className="mt-1 min-w-0">{children}</div>
      {rodape && <div className="mt-auto pt-3">{rodape}</div>}
    </LiquidGlass>
  );
}
