import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { formatarData, formatarDiaMes, nomeDoDia, type DataISO } from "@/domain/datas";
import { formatarMoeda, totalDaCompra, type ResumoPeriodo } from "@/domain/fornecedores";
import { escalaY } from "@/lib/escala";
import type { CompraRegistrada } from "./fornecedores-service";

export interface DadosRelatorio {
  resumo: ResumoPeriodo;
  anterior: ResumoPeriodo;
  compras: CompraRegistrada[];
  entregas: { realizadas: number; letivos: number; canceladas: number };
  geradoPor: string;
  geradoEm: Date;
}

// A4 em pontos.
const LARGURA = 595.28;
const ALTURA = 841.89;
const MARGEM = 48;
const UTIL = LARGURA - MARGEM * 2;

const COR = {
  texto: rgb(0.09, 0.1, 0.11),
  secundario: rgb(0.42, 0.44, 0.48),
  linha: rgb(0.86, 0.87, 0.89),
  fundo: rgb(0.965, 0.97, 0.975),
  destaque: rgb(0.165, 0.435, 0.867),
  destaqueClaro: rgb(0.87, 0.92, 0.99),
  sucesso: rgb(0.13, 0.52, 0.33),
  perigo: rgb(0.75, 0.2, 0.22),
};

// Fontes padrao do PDF usam WinAnsi: qualquer caractere fora dele (ex.: emoji em
// um nome digitado) vira "?" em vez de quebrar a geracao.
// Caracteres do WinAnsi entre 0x80 e 0x9F (aspas curvas, travessoes, euro etc.).
const EXTRAS_WINANSI = new Set(
  [
    0x20ac, 0x201a, 0x192, 0x201e, 0x2026, 0x2020, 0x2021, 0x2c6, 0x2030, 0x160, 0x2039, 0x152,
    0x17d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x2dc, 0x2122, 0x161, 0x203a,
    0x153, 0x17e, 0x178,
  ].map((c) => String.fromCodePoint(c)),
);
function seguro(texto: string): string {
  return [...texto]
    .map((ch) => {
      const c = ch.codePointAt(0)!;
      return (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || EXTRAS_WINANSI.has(ch)
        ? ch
        : "?";
    })
    .join("");
}

function hora(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(d)
    .replace(",", " às");
}

class Documento {
  paginas: PDFPage[] = [];
  pagina!: PDFPage;
  y = 0;

  constructor(
    private pdf: PDFDocument,
    private normal: PDFFont,
    private negrito: PDFFont,
  ) {
    this.novaPagina();
  }

  novaPagina() {
    this.pagina = this.pdf.addPage([LARGURA, ALTURA]);
    this.paginas.push(this.pagina);
    this.y = ALTURA - MARGEM;
  }

  /** Garante espaco vertical; senao, comeca outra pagina. */
  espaco(altura: number) {
    if (this.y - altura < MARGEM + 24) this.novaPagina();
  }

  largura(texto: string, tamanho: number, negrito = false) {
    return (negrito ? this.negrito : this.normal).widthOfTextAtSize(seguro(texto), tamanho);
  }

  /** Corta com reticencias para caber em `max` pontos. */
  caber(texto: string, tamanho: number, max: number, negrito = false) {
    let t = seguro(texto);
    if (this.largura(t, tamanho, negrito) <= max) return t;
    while (t.length > 1 && this.largura(`${t}…`, tamanho, negrito) > max) t = t.slice(0, -1);
    return `${t.trimEnd()}…`;
  }

  texto(
    texto: string,
    x: number,
    y: number,
    opcoes: {
      tamanho?: number;
      negrito?: boolean;
      cor?: ReturnType<typeof rgb>;
      alinhar?: "esquerda" | "direita" | "centro";
      max?: number;
    } = {},
  ) {
    const { tamanho = 10, negrito = false, cor = COR.texto, alinhar = "esquerda" } = opcoes;
    const t = opcoes.max ? this.caber(texto, tamanho, opcoes.max, negrito) : seguro(texto);
    const w = this.largura(t, tamanho, negrito);
    const px = alinhar === "direita" ? x - w : alinhar === "centro" ? x - w / 2 : x;
    this.pagina.drawText(t, {
      x: px,
      y,
      size: tamanho,
      font: negrito ? this.negrito : this.normal,
      color: cor,
    });
  }

  linhaH(y: number, cor = COR.linha, x1 = MARGEM, x2 = LARGURA - MARGEM) {
    this.pagina.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness: 0.6, color: cor });
  }

  titulo(texto: string) {
    this.espaco(40);
    this.y -= 22;
    this.texto(texto, MARGEM, this.y, { tamanho: 12, negrito: true });
    this.y -= 10;
  }

  /**
   * Tabela simples: cabecalho cinza e linhas com divisoria. Colunas com largura
   * relativa; numeros alinhados a direita. Repete o cabecalho ao virar a pagina.
   */
  tabela(
    colunas: Array<{ titulo: string; peso: number; direita?: boolean }>,
    linhas: string[][],
    rodape?: string[],
  ) {
    const somaPesos = colunas.reduce((s, c) => s + c.peso, 0);
    const larguras = colunas.map((c) => (c.peso / somaPesos) * UTIL);
    const xs = larguras.map((_, i) => MARGEM + larguras.slice(0, i).reduce((s, w) => s + w, 0));
    const ALT = 20;

    const cabecalho = () => {
      this.pagina.drawRectangle({
        x: MARGEM,
        y: this.y - ALT,
        width: UTIL,
        height: ALT,
        color: COR.fundo,
      });
      colunas.forEach((c, i) => {
        const x = c.direita ? xs[i] + larguras[i] - 8 : xs[i] + 8;
        this.texto(c.titulo, x, this.y - 13.5, {
          tamanho: 8.5,
          negrito: true,
          cor: COR.secundario,
          alinhar: c.direita ? "direita" : "esquerda",
          max: larguras[i] - 16,
        });
      });
      this.y -= ALT;
    };

    this.espaco(ALT * 3);
    cabecalho();
    const desenhar = (celulas: string[], negrito: boolean) => {
      if (this.y - ALT < MARGEM + 24) {
        this.novaPagina();
        cabecalho();
      }
      celulas.forEach((cel, i) => {
        const c = colunas[i];
        const x = c.direita ? xs[i] + larguras[i] - 8 : xs[i] + 8;
        this.texto(cel, x, this.y - 13.5, {
          tamanho: 9,
          negrito,
          alinhar: c.direita ? "direita" : "esquerda",
          max: larguras[i] - 16,
        });
      });
      this.y -= ALT;
      this.linhaH(this.y);
    };
    for (const l of linhas) desenhar(l, false);
    if (rodape) desenhar(rodape, true);
  }

  rodapes() {
    const total = this.paginas.length;
    this.paginas.forEach((p, i) => {
      p.drawLine({
        start: { x: MARGEM, y: MARGEM - 8 },
        end: { x: LARGURA - MARGEM, y: MARGEM - 8 },
        thickness: 0.6,
        color: COR.linha,
      });
      const esquerda = "Lanche Escolar · Relatório de fornecedores";
      const direita = `Página ${i + 1} de ${total}`;
      p.drawText(seguro(esquerda), {
        x: MARGEM,
        y: MARGEM - 22,
        size: 8,
        font: this.normal,
        color: COR.secundario,
      });
      p.drawText(direita, {
        x: LARGURA - MARGEM - this.normal.widthOfTextAtSize(direita, 8),
        y: MARGEM - 22,
        size: 8,
        font: this.normal,
        color: COR.secundario,
      });
    });
  }
}

function variacao(atual: number, anterior: number): { texto: string; cor: ReturnType<typeof rgb> } {
  if (anterior === 0) return { texto: atual ? "sem base anterior" : "igual", cor: COR.secundario };
  const p = ((atual - anterior) / anterior) * 100;
  const arred = Math.round(p * 10) / 10;
  if (arred === 0) return { texto: "igual aos 7 dias anteriores", cor: COR.secundario };
  // Gastar mais e alerta (vermelho); gastar menos, verde.
  return {
    texto: `${arred > 0 ? "+" : ""}${String(arred).replace(".", ",")}% vs 7 dias anteriores`,
    cor: arred > 0 ? COR.perigo : COR.sucesso,
  };
}

/** Grafico de linha do gasto diario, desenhado com primitivas do PDF. */
function graficoLinha(doc: Documento, porDia: ResumoPeriodo["porDia"]) {
  const altura = 150;
  doc.espaco(altura + 40);
  const p = doc.pagina;
  const x0 = MARGEM + 52;
  const x1 = LARGURA - MARGEM - 8;
  const yBase = doc.y - altura;
  const yTopo = doc.y - 8;
  const { teto, marcas } = escalaY(Math.max(...porDia.map((d) => d.totalCentavos), 100), false);
  const xi = (i: number) => x0 + (porDia.length <= 1 ? 0 : (i / (porDia.length - 1)) * (x1 - x0));
  const yv = (v: number) => yBase + (v / teto) * (yTopo - yBase);

  for (const marca of marcas) {
    const y = yv(marca);
    p.drawLine({
      start: { x: x0, y },
      end: { x: x1, y },
      thickness: 0.5,
      color: COR.linha,
      dashArray: marca === 0 ? undefined : [2, 3],
    });
    doc.texto(formatarMoeda(marca), x0 - 8, y - 3, {
      tamanho: 7.5,
      cor: COR.secundario,
      alinhar: "direita",
    });
  }

  // Area clara sob a linha. drawSvgPath usa coordenadas de SVG (y para baixo) a
  // partir da origem informada; com origem no topo da pagina, y_svg = ALTURA - y.
  const pontos = porDia.map((d, i) => ({ x: xi(i), y: yv(d.totalCentavos) }));
  const caminho = [
    `M ${pontos[0].x} ${ALTURA - yBase}`,
    ...pontos.map((pt) => `L ${pt.x} ${ALTURA - pt.y}`),
    `L ${pontos[pontos.length - 1].x} ${ALTURA - yBase}`,
    "Z",
  ].join(" ");
  p.drawSvgPath(caminho, { x: 0, y: ALTURA, color: COR.destaqueClaro });
  for (let i = 0; i < pontos.length - 1; i++) {
    p.drawLine({ start: pontos[i], end: pontos[i + 1], thickness: 1.8, color: COR.destaque });
  }
  pontos.forEach((pt, i) => {
    p.drawCircle({
      x: pt.x,
      y: pt.y,
      size: 3,
      color: rgb(1, 1, 1),
      borderColor: COR.destaque,
      borderWidth: 1.5,
    });
    const d = porDia[i];
    doc.texto(formatarDiaMes(d.data), pt.x, yBase - 14, {
      tamanho: 7.5,
      cor: COR.secundario,
      alinhar: "centro",
    });
    doc.texto(nomeDoDia(d.data).slice(0, 3), pt.x, yBase - 24, {
      tamanho: 7,
      cor: COR.secundario,
      alinhar: "centro",
    });
  });
  doc.y = yBase - 34;
}

export async function gerarRelatorioPdf(d: DadosRelatorio): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrito = await pdf.embedFont(StandardFonts.HelveticaBold);
  const periodo = `${formatarData(d.resumo.inicio)} a ${formatarData(d.resumo.fim)}`;
  pdf.setTitle(`Relatório de fornecedores - ${periodo}`);
  pdf.setAuthor(seguro(d.geradoPor));
  pdf.setCreator("Lanche Escolar");
  pdf.setProducer("Lanche Escolar");
  pdf.setCreationDate(d.geradoEm);

  const doc = new Documento(pdf, normal, negrito);
  const { resumo } = d;

  // Cabecalho
  doc.pagina.drawRectangle({ x: MARGEM, y: doc.y - 3, width: 28, height: 3, color: COR.destaque });
  doc.y -= 20;
  doc.texto("LANCHE ESCOLAR", MARGEM, doc.y, { tamanho: 8, negrito: true, cor: COR.secundario });
  doc.y -= 24;
  doc.texto("Relatório de fornecedores", MARGEM, doc.y, { tamanho: 20, negrito: true });
  doc.y -= 18;
  doc.texto(`Últimos 7 dias · ${periodo}`, MARGEM, doc.y, { tamanho: 10.5, cor: COR.secundario });
  doc.texto(`Gerado em ${hora(d.geradoEm)} por ${d.geradoPor}`, LARGURA - MARGEM, doc.y, {
    tamanho: 8.5,
    cor: COR.secundario,
    alinhar: "direita",
    max: 220,
  });
  doc.y -= 16;
  doc.linhaH(doc.y);

  // Indicadores
  const caixas = [
    {
      rotulo: "Total cobrado",
      valor: formatarMoeda(resumo.totalCentavos),
      nota: variacao(resumo.totalCentavos, d.anterior.totalCentavos),
    },
    {
      rotulo: "Unidades recebidas",
      valor: resumo.quantidade.toLocaleString("pt-BR"),
      nota: { texto: `${resumo.lancamentos} lançamentos`, cor: COR.secundario },
    },
    {
      rotulo: "Entregas realizadas",
      valor: `${d.entregas.realizadas} de ${d.entregas.letivos}`,
      nota: {
        texto: d.entregas.canceladas
          ? `${d.entregas.canceladas} cancelada${d.entregas.canceladas > 1 ? "s" : ""}`
          : "dias letivos no período",
        cor: COR.secundario,
      },
    },
    {
      rotulo: "Custo por entrega",
      valor: d.entregas.realizadas
        ? formatarMoeda(Math.round(resumo.totalCentavos / d.entregas.realizadas))
        : "-",
      nota: { texto: "total cobrado / entregas", cor: COR.secundario },
    },
  ];
  const gap = 10;
  const w = (UTIL - gap * 3) / 4;
  const alturaCaixa = 64;
  doc.y -= 16;
  caixas.forEach((c, i) => {
    const x = MARGEM + i * (w + gap);
    doc.pagina.drawRectangle({
      x,
      y: doc.y - alturaCaixa,
      width: w,
      height: alturaCaixa,
      color: COR.fundo,
      borderColor: COR.linha,
      borderWidth: 0.6,
    });
    doc.texto(c.rotulo, x + 10, doc.y - 16, { tamanho: 8, cor: COR.secundario, max: w - 20 });
    doc.texto(c.valor, x + 10, doc.y - 36, { tamanho: 14, negrito: true, max: w - 20 });
    doc.texto(c.nota.texto, x + 10, doc.y - 52, { tamanho: 7.5, cor: c.nota.cor, max: w - 20 });
  });
  doc.y -= alturaCaixa;

  doc.titulo("Gasto por dia");
  if (resumo.lancamentos === 0) {
    doc.y -= 14;
    doc.texto("Nenhuma cobrança registrada no período.", MARGEM, doc.y, { cor: COR.secundario });
    doc.y -= 8;
  } else {
    graficoLinha(doc, resumo.porDia);
  }

  if (resumo.lancamentos > 0) {
    doc.titulo("Por fornecedor");
    doc.tabela(
      [
        { titulo: "Fornecedor", peso: 3.2 },
        { titulo: "Lançamentos", peso: 1.2, direita: true },
        { titulo: "Unidades", peso: 1.2, direita: true },
        { titulo: "Total", peso: 1.5, direita: true },
        { titulo: "Participação", peso: 1.3, direita: true },
      ],
      resumo.porFornecedor.map((f) => [
        f.nome,
        String(f.lancamentos),
        f.quantidade.toLocaleString("pt-BR"),
        formatarMoeda(f.totalCentavos),
        `${String(Math.round((f.totalCentavos / resumo.totalCentavos) * 1000) / 10).replace(".", ",")}%`,
      ]),
      [
        "Total",
        String(resumo.lancamentos),
        resumo.quantidade.toLocaleString("pt-BR"),
        formatarMoeda(resumo.totalCentavos),
        "100%",
      ],
    );

    doc.titulo("Por item");
    doc.tabela(
      [
        { titulo: "Item", peso: 3.2 },
        { titulo: "Unidades", peso: 1.2, direita: true },
        { titulo: "Preço médio", peso: 1.4, direita: true },
        { titulo: "Total", peso: 1.5, direita: true },
      ],
      resumo.porItem.map((i) => [
        i.nome,
        i.quantidade.toLocaleString("pt-BR"),
        formatarMoeda(i.precoMedioCentavos),
        formatarMoeda(i.totalCentavos),
      ]),
    );

    doc.titulo("Lançamentos");
    const ordenadas = [...d.compras].sort(
      (a, b) => a.data.localeCompare(b.data) || a.fornecedor.localeCompare(b.fornecedor),
    );
    doc.tabela(
      [
        { titulo: "Data", peso: 1 },
        { titulo: "Fornecedor", peso: 2.2 },
        { titulo: "Item", peso: 2.2 },
        { titulo: "Qtd.", peso: 0.8, direita: true },
        { titulo: "Preço un.", peso: 1.2, direita: true },
        { titulo: "Total", peso: 1.3, direita: true },
      ],
      ordenadas.map((c) => [
        formatarDiaMes(c.data as DataISO),
        c.fornecedor,
        c.item,
        c.quantidade.toLocaleString("pt-BR"),
        formatarMoeda(c.precoUnitarioCentavos),
        formatarMoeda(totalDaCompra(c)),
      ]),
    );
  }

  doc.rodapes();
  return pdf.save();
}
