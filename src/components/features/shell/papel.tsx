"use client";

import { createContext, useContext } from "react";

type Papel = "ADMIN" | "OPERADOR";

const PapelContexto = createContext<Papel>("OPERADOR");

/** Papel do usuario logado, para esconder na interface o que o servidor bloqueia. */
export function ProvedorPapel({ papel, children }: { papel: Papel; children: React.ReactNode }) {
  return <PapelContexto.Provider value={papel}>{children}</PapelContexto.Provider>;
}

export function useEhAdmin(): boolean {
  return useContext(PapelContexto) === "ADMIN";
}
