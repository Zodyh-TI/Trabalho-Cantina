"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/cn";

export interface ProdutoOpcao {
  id: string;
  nome: string;
  categoria: "LANCHE" | "BEBIDA" | "BISCOITO";
}

const GRUPOS = [
  ["LANCHE", "Lanches"],
  ["BEBIDA", "Bebidas"],
  ["BISCOITO", "Biscoitos"],
] as const;

const semAcento = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Campo de busca de produto por nome, com a lista agrupada por categoria (combobox). */
export function BuscaProduto({
  rotulo,
  produtos,
  valor,
  onChange,
  invalido,
}: {
  rotulo: string;
  produtos: ProdutoOpcao[];
  valor: string | null;
  onChange: (id: string) => void;
  invalido?: boolean;
}) {
  const id = useId();
  const escolhido = produtos.find((p) => p.id === valor) ?? null;
  const [texto, setTexto] = useState(escolhido?.nome ?? "");
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const filtro = semAcento(texto === escolhido?.nome ? "" : texto);
  const visiveis = GRUPOS.flatMap(([cat]) =>
    produtos.filter((p) => p.categoria === cat && semAcento(p.nome).includes(filtro)),
  );

  const escolher = (p: ProdutoOpcao) => {
    onChange(p.id);
    setTexto(p.nome);
    setAberto(false);
  };

  return (
    <div className="relative flex flex-col gap-1.5">
      <label htmlFor={`${id}-campo`} className="text-sm text-secondary">
        {rotulo}
      </label>
      <input
        id={`${id}-campo`}
        role="combobox"
        aria-expanded={aberto}
        aria-controls={`${id}-lista`}
        aria-autocomplete="list"
        aria-invalid={invalido || undefined}
        autoComplete="off"
        value={texto}
        placeholder="Buscar produto"
        onFocus={() => setAberto(true)}
        onBlur={() => setTimeout(() => setAberto(false), 120)}
        onChange={(e) => {
          setTexto(e.target.value);
          setAberto(true);
          setAtivo(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setAberto(true);
            setAtivo((i) => Math.min(visiveis.length - 1, i + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setAtivo((i) => Math.max(0, i - 1));
          } else if (e.key === "Enter" && aberto && visiveis[ativo]) {
            e.preventDefault();
            escolher(visiveis[ativo]);
          } else if (e.key === "Escape") {
            setAberto(false);
          }
        }}
        className={cn(
          "focus-ring h-10 w-full rounded-[12px] border bg-campo px-3 text-base text-primary outline-none placeholder:text-secondary",
          invalido ? "border-danger/60" : "border-tinta/10",
        )}
      />
      {aberto && visiveis.length > 0 && (
        <ul
          id={`${id}-lista`}
          role="listbox"
          aria-label={rotulo}
          className="absolute inset-x-0 top-full z-40 mt-1 max-h-64 overflow-y-auto rounded-[14px] border border-line bg-menu p-1 shadow-panel"
        >
          {GRUPOS.map(([cat, nomeGrupo]) => {
            const doGrupo = visiveis.filter((p) => p.categoria === cat);
            if (doGrupo.length === 0) return null;
            return (
              <li key={cat} role="presentation">
                <p className="px-2.5 pt-2 pb-1 text-xs text-secondary">{nomeGrupo}</p>
                <ul role="group" aria-label={nomeGrupo}>
                  {doGrupo.map((p) => {
                    const i = visiveis.indexOf(p);
                    return (
                      <li
                        key={p.id}
                        role="option"
                        aria-selected={p.id === valor}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          escolher(p);
                        }}
                        className={cn(
                          "cursor-pointer rounded-[10px] px-2.5 py-1.5 text-base",
                          i === ativo ? "bg-tinta/10" : "hover:bg-tinta/6",
                        )}
                      >
                        {p.nome}
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
