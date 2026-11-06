import { cn } from "@/lib/cn";

/** Placeholder de carregamento com brilho suave atravessando (1.4s). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton rounded-[10px]", className)} />;
}
