// Sinais de curta duracao entre o login e o app para costurar as animacoes de
// entrada e saida sem tela branca. Vivem no sessionStorage e sao lidos uma vez.

const CHAVE = "transicao";

export type Transicao = "login" | "logout";

export function marcarTransicao(tipo: Transicao): void {
  try {
    sessionStorage.setItem(CHAVE, tipo);
  } catch {
    // Armazenamento indisponivel: as telas apenas usam a animacao padrao.
  }
}

export function consumirTransicao(): Transicao | null {
  if (typeof window === "undefined") return null;
  try {
    const valor = sessionStorage.getItem(CHAVE);
    sessionStorage.removeItem(CHAVE);
    return valor === "login" || valor === "logout" ? valor : null;
  } catch {
    return null;
  }
}

/** Pede ao fundo para desfocar mais durante a transicao do login para o painel. */
export const EVENTO_FUNDO = "fundo:desfocar";
