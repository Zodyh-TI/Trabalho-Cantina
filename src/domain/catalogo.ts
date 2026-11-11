import type { Categoria } from "./menu-rules";

export type UnidadeItem = "UNIDADE" | "CAIXA" | "PACOTE" | "LITRO";

export const ROTULO_UNIDADE: Record<UnidadeItem, string> = {
  UNIDADE: "unidade",
  CAIXA: "caixa",
  PACOTE: "pacote",
  LITRO: "litro",
};

export interface ItemCatalogoInicial {
  nome: string;
  categoria: Categoria;
  compativelComLanche: boolean;
  unidade: UnidadeItem;
  /** Custo unitario de referencia em centavos (valores ilustrativos). */
  custoReferenciaCentavos: number;
}

/** Catalogo inicial do cardapio (seed). */
export const CATALOGO_INICIAL: readonly ItemCatalogoInicial[] = [
  {
    nome: "Pão com carne",
    categoria: "LANCHE",
    compativelComLanche: true,
    unidade: "UNIDADE",
    custoReferenciaCentavos: 320,
  },
  {
    nome: "Pão com frango",
    categoria: "LANCHE",
    compativelComLanche: true,
    unidade: "UNIDADE",
    custoReferenciaCentavos: 300,
  },
  {
    nome: "Pão com queijo e presunto",
    categoria: "LANCHE",
    compativelComLanche: true,
    unidade: "UNIDADE",
    custoReferenciaCentavos: 280,
  },
  {
    nome: "Empadinha",
    categoria: "LANCHE",
    compativelComLanche: true,
    unidade: "UNIDADE",
    custoReferenciaCentavos: 250,
  },
  {
    nome: "Suco de laranja",
    categoria: "BEBIDA",
    compativelComLanche: true,
    unidade: "UNIDADE",
    custoReferenciaCentavos: 150,
  },
  {
    nome: "Suco de maçã",
    categoria: "BEBIDA",
    compativelComLanche: true,
    unidade: "UNIDADE",
    custoReferenciaCentavos: 160,
  },
  {
    nome: "Suco de uva",
    categoria: "BEBIDA",
    compativelComLanche: true,
    unidade: "UNIDADE",
    custoReferenciaCentavos: 170,
  },
  {
    nome: "Suco de uva de soja",
    categoria: "BEBIDA",
    compativelComLanche: true,
    unidade: "UNIDADE",
    custoReferenciaCentavos: 190,
  },
  {
    nome: "Água de coco",
    categoria: "BEBIDA",
    compativelComLanche: true,
    unidade: "UNIDADE",
    custoReferenciaCentavos: 210,
  },
  {
    nome: "Achocolatado",
    categoria: "BEBIDA",
    compativelComLanche: false,
    unidade: "UNIDADE",
    custoReferenciaCentavos: 180,
  },
  {
    nome: "Vitamina",
    categoria: "BEBIDA",
    compativelComLanche: false,
    unidade: "UNIDADE",
    custoReferenciaCentavos: 200,
  },
  {
    nome: "Maizena",
    categoria: "BISCOITO",
    compativelComLanche: true,
    unidade: "PACOTE",
    custoReferenciaCentavos: 90,
  },
  {
    nome: "Cream Cracker",
    categoria: "BISCOITO",
    compativelComLanche: true,
    unidade: "PACOTE",
    custoReferenciaCentavos: 95,
  },
  {
    nome: "Polvilho",
    categoria: "BISCOITO",
    compativelComLanche: true,
    unidade: "PACOTE",
    custoReferenciaCentavos: 110,
  },
  {
    nome: "Salgadinho de mandioca",
    categoria: "BISCOITO",
    compativelComLanche: true,
    unidade: "PACOTE",
    custoReferenciaCentavos: 120,
  },
  {
    nome: "Salgadinho de batata-doce",
    categoria: "BISCOITO",
    compativelComLanche: true,
    unidade: "PACOTE",
    custoReferenciaCentavos: 125,
  },
];
