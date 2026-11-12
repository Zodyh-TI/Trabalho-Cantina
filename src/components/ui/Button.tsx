import { forwardRef } from "react";
import { cn } from "@/lib/cn";
import { Spinner } from "./Spinner";
import { LiquidGlass } from "./LiquidGlass";

type Variante = "primario" | "vidro" | "fantasma" | "perigo";
type Tamanho = "sm" | "md";

const VARIANTES: Record<Variante, string> = {
  // Vidro tingido de azul (equivalente ao tintColor do expo-glass-effect).
  primario: "glass glass-tint-accent glass-interativo text-white",
  vidro: "glass glass-interativo text-primary",
  fantasma: "bg-transparent text-secondary hover:bg-glass hover:text-primary",
  perigo: "glass glass-interativo text-danger-text",
};

const TAMANHOS: Record<Tamanho, string> = {
  sm: "h-8 px-3 text-sm gap-1.5",
  md: "h-10 px-4 text-base gap-2",
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante;
  tamanho?: Tamanho;
  carregando?: boolean;
  icone?: React.ReactNode;
}

/**
 * Botao em pilula. Em carregamento o texto some por opacidade e o spinner ocupa o
 * mesmo lugar, sem mudar a largura.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variante = "vidro",
    tamanho = "md",
    carregando = false,
    icone,
    className,
    children,
    disabled,
    type = "button",
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || carregando}
      aria-busy={carregando || undefined}
      className={cn(
        "pressable focus-ring inline-flex shrink-0 cursor-pointer items-center justify-center rounded-pill font-medium whitespace-nowrap select-none",
        "disabled:cursor-not-allowed disabled:opacity-45",
        carregando && "disabled:opacity-100",
        VARIANTES[variante],
        TAMANHOS[tamanho],
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          "inline-flex items-center gap-[inherit] transition-opacity duration-150 ease-out",
          carregando && "opacity-0",
        )}
      >
        {icone}
        {children}
      </span>
      <span
        aria-hidden
        className={cn(
          "absolute inset-0 flex items-center justify-center transition-opacity duration-150 ease-out",
          carregando ? "opacity-100" : "opacity-0",
        )}
      >
        {carregando && <Spinner />}
      </span>
    </button>
  );
});

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  rotulo: string;
  tamanho?: "sm" | "md";
  ativo?: boolean;
}

/**
 * Botao redondo de Liquid Glass (variante clear, com refracao, brilho e elastico) e
 * rotulo acessivel obrigatorio.
 */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { rotulo, tamanho = "md", ativo = false, className, children, type = "button", ...props },
  ref,
) {
  return (
    <LiquidGlass
      ref={ref as React.Ref<HTMLElement>}
      as="button"
      variant="clear"
      radius="pill"
      interactive
      type={type}
      aria-label={rotulo}
      title={rotulo}
      className={cn(
        "focus-ring inline-flex shrink-0 cursor-pointer items-center justify-center rounded-pill",
        "disabled:cursor-not-allowed disabled:opacity-45",
        ativo ? "lg-ativo text-sobre-solido" : "text-primary",
        tamanho === "md" ? "size-10" : "size-8",
        className,
      )}
      {...(props as React.HTMLAttributes<HTMLElement>)}
    >
      {children}
    </LiquidGlass>
  );
});
