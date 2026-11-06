import type { Categoria } from "./menu-rules";

export interface ItemCatalogoInicial {
  nome: string;
  categoria: Categoria;
  compativelComLanche: boolean;
}

/** Catalogo inicial do cardapio (seed). */
export const CATALOGO_INICIAL: readonly ItemCatalogoInicial[] = [
  { nome: "Pão com carne", categoria: "LANCHE", compativelComLanche: true },
  { nome: "Pão com frango", categoria: "LANCHE", compativelComLanche: true },
  { nome: "Pão com queijo e presunto", categoria: "LANCHE", compativelComLanche: true },
  { nome: "Empadinha", categoria: "LANCHE", compativelComLanche: true },
  { nome: "Suco de laranja", categoria: "BEBIDA", compativelComLanche: true },
  { nome: "Suco de maçã", categoria: "BEBIDA", compativelComLanche: true },
  { nome: "Suco de uva", categoria: "BEBIDA", compativelComLanche: true },
  { nome: "Suco de uva de soja", categoria: "BEBIDA", compativelComLanche: true },
  { nome: "Água de coco", categoria: "BEBIDA", compativelComLanche: true },
  { nome: "Achocolatado", categoria: "BEBIDA", compativelComLanche: false },
  { nome: "Vitamina", categoria: "BEBIDA", compativelComLanche: false },
  { nome: "Maizena", categoria: "BISCOITO", compativelComLanche: true },
  { nome: "Cream Cracker", categoria: "BISCOITO", compativelComLanche: true },
  { nome: "Polvilho", categoria: "BISCOITO", compativelComLanche: true },
  { nome: "Salgadinho de mandioca", categoria: "BISCOITO", compativelComLanche: true },
  { nome: "Salgadinho de batata-doce", categoria: "BISCOITO", compativelComLanche: true },
];
