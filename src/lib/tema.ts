// Tema do app no cliente: aplica no <html> e anima a troca com View Transitions.
// A escolha e gravada no servidor (Usuario.tema) pela action definirTemaAcao.

export type Tema = "CLARO" | "ESCURO" | "SISTEMA";

const ATRIBUTO: Record<Tema, string | null> = { CLARO: "light", ESCURO: "dark", SISTEMA: null };

/** Tema efetivo agora: o escolhido, ou o do sistema quando a escolha e "Sistema". */
export function temaResolvido(): "CLARO" | "ESCURO" {
  const atributo = document.documentElement.dataset.theme;
  if (atributo === "light") return "CLARO";
  if (atributo === "dark") return "ESCURO";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "CLARO" : "ESCURO";
}

/** Aplica o tema no <html>. Cruzamento de 200ms quando ha View Transitions e movimento. */
export function aplicarTema(tema: Tema): void {
  const html = document.documentElement;
  const mudar = () => {
    const valor = ATRIBUTO[tema];
    if (valor) html.dataset.theme = valor;
    else delete html.dataset.theme;
  };
  const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const doc = document as Document & {
    startViewTransition?: (opcoes: { update: () => void; types: string[] }) => unknown;
  };
  if (reduzido || typeof doc.startViewTransition !== "function") {
    mudar();
    return;
  }
  try {
    doc.startViewTransition({ update: mudar, types: ["tema"] });
  } catch {
    mudar();
  }
}
