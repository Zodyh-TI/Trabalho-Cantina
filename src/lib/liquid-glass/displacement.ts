// Mapa de deslocamento do Liquid Glass, calculado por fisica (como em kube.io,
// "Liquid Glass in the Browser: Refraction with CSS and SVG").
//
// A borda do vidro e uma lente: perfil de superficie "squircle convexo"
// y = (1 - (1 - x)^4)^(1/4), com x de 0 (borda) a 1 (fim da faixa). Para cada distancia da
// borda, um raio vertical atravessa a superficie e refrata (Snell, ar 1.0 -> vidro 1.5).
// O desvio horizontal ate o fundo e o deslocamento daquele ponto, sempre para dentro.
// O centro (alem da faixa) fica neutro: R = G = 128, sem deslocamento.
//
// Codificacao (feDisplacementMap): R = 128 + dx * 127, G = 128 + dy * 127, com dx, dy
// normalizados pelo maior deslocamento. O atributo `scale` do filtro devolve a escala em px.

export const INDICE_VIDRO = 1.5;
/** Faixa da borda, em fracao do menor lado (12 a 20%). */
export const FAIXA_PADRAO = 0.16;

/** Perfil squircle convexo: 0 na borda, 1 no fim da faixa, derivada suave no encontro. */
export function perfilSquircle(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return Math.pow(1 - Math.pow(1 - t, 4), 1 / 4);
}

/**
 * Deslocamento horizontal (em unidades da espessura) de um raio vertical que entra na
 * superficie no ponto x. Positivo = para dentro do vidro.
 */
export function desvioRefracao(x: number, indice = INDICE_VIDRO): number {
  const d = 0.001;
  const a = Math.max(0, x - d);
  const b = Math.min(1, x + d);
  const derivada = (perfilSquircle(b) - perfilSquircle(a)) / (b - a);
  // Normal da superficie (aponta para fora, para cima): (-f', 1) normalizada.
  const len = Math.hypot(derivada, 1);
  const nx = -derivada / len;
  const ny = 1 / len;
  // Raio incidente para baixo: i = (0, -1). Snell vetorial com eta = n1 / n2.
  const eta = 1 / indice;
  const cosi = ny;
  const k = 1 - eta * eta * (1 - cosi * cosi);
  const fator = eta * cosi - Math.sqrt(k);
  const tx = fator * nx;
  const ty = -eta + fator * ny;
  // Percorre a altura do vidro naquele ponto ate o fundo.
  const altura = perfilSquircle(x);
  return (tx / -ty) * altura;
}

/** Tabela de deslocamentos ao longo da faixa, normalizada (maximo = 1). */
export function tabelaDeslocamento(amostras = 128): { valores: Float32Array; maximo: number } {
  const valores = new Float32Array(amostras);
  let maximo = 0;
  for (let i = 0; i < amostras; i++) {
    const v = desvioRefracao(i / (amostras - 1));
    valores[i] = v;
    if (Math.abs(v) > maximo) maximo = Math.abs(v);
  }
  if (maximo > 0) for (let i = 0; i < amostras; i++) valores[i] /= maximo;
  return { valores, maximo };
}

let tabela: Float32Array | null = null;
function deslocamentoNormalizado(x: number): number {
  tabela ??= tabelaDeslocamento().valores;
  const p = Math.min(1, Math.max(0, x)) * (tabela.length - 1);
  const i = Math.floor(p);
  const f = p - i;
  return i >= tabela.length - 1
    ? tabela[tabela.length - 1]
    : tabela[i] * (1 - f) + tabela[i + 1] * f;
}

/**
 * Pixels RGBA do mapa para um retangulo arredondado de largura x altura e raio dados.
 * Para cada pixel: distancia ate a borda (campo de distancia do retangulo arredondado)
 * e direcao da normal; dentro da faixa, desloca para dentro conforme a tabela.
 */
export function calcularMapa(
  largura: number,
  altura: number,
  raio: number,
  faixa = FAIXA_PADRAO,
): Uint8ClampedArray {
  const w = Math.max(1, Math.round(largura));
  const h = Math.max(1, Math.round(altura));
  const r = Math.min(Math.max(0, raio), w / 2, h / 2);
  const banda = Math.max(2, Math.min(w, h) * faixa);
  const px = new Uint8ClampedArray(w * h * 4);
  const meioX = w / 2;
  const meioY = h / 2;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      px[o + 2] = 128;
      px[o + 3] = 255;
      // Coordenadas a partir do centro, no quadrante positivo.
      const cx = x + 0.5 - meioX;
      const cy = y + 0.5 - meioY;
      const qx = Math.abs(cx) - (meioX - r);
      const qy = Math.abs(cy) - (meioY - r);
      let dist: number; // distancia ate a borda, positiva dentro
      let nx: number; // normal para fora
      let ny: number;
      if (qx > 0 && qy > 0) {
        const l = Math.hypot(qx, qy);
        dist = r - l;
        nx = qx / (l || 1);
        ny = qy / (l || 1);
      } else if (qx > qy) {
        dist = r - qx;
        nx = 1;
        ny = 0;
      } else {
        dist = r - qy;
        nx = 0;
        ny = 1;
      }
      if (dist >= banda || dist < 0) {
        px[o] = 128;
        px[o + 1] = 128;
        continue;
      }
      const m = deslocamentoNormalizado(dist / banda);
      // Desloca para dentro: oposto a normal, com o sinal do quadrante.
      const dx = -nx * Math.sign(cx || 1) * m;
      const dy = -ny * Math.sign(cy || 1) * m;
      px[o] = Math.round(128 + dx * 127);
      px[o + 1] = Math.round(128 + dy * 127);
    }
  }
  return px;
}

/** Escala do filtro (40 a 80 px) conforme a espessura visual do elemento. */
export function escalaPara(largura: number, altura: number): number {
  const menor = Math.min(largura, altura);
  return Math.round(Math.min(80, Math.max(40, menor * 0.9)));
}

const cache = new Map<string, string>();

/**
 * Data URL (PNG) do mapa, com cache por largura x altura x raio. So no navegador.
 * Devolve null quando nao ha canvas (servidor, testes).
 */
export function mapaDataUrl(largura: number, altura: number, raio: number): string | null {
  const w = Math.max(1, Math.round(largura));
  const h = Math.max(1, Math.round(altura));
  const r = Math.round(raio);
  const chave = `${w}x${h}x${r}`;
  const pronto = cache.get(chave);
  if (pronto) return pronto;
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const imagem = ctx.createImageData(w, h);
  imagem.data.set(calcularMapa(w, h, r));
  ctx.putImageData(imagem, 0, 0);
  const url = canvas.toDataURL("image/png");
  cache.set(chave, url);
  return url;
}
