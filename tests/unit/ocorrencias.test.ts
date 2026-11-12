import { describe, expect, it } from "vitest";
import {
  contarAspectos,
  diaParaAvaliar,
  distribuicaoNotas,
  lerAspectos,
  notaMediaPorItem,
  resumoOcorrencias,
  type OcorrenciaResumo,
} from "@/domain/ocorrencias";
import { tipoPeloConteudo } from "@/server/anexos";

describe("lanche a avaliar", () => {
  const QUA = "2026-11-11";
  it("hoje quando ha entrega hoje; senao o ultimo dia letivo com entrega (ate 3)", () => {
    expect(diaParaAvaliar(QUA, {}, new Set([QUA]))).toBe(QUA);
    expect(diaParaAvaliar(QUA, {}, new Set(["2026-11-10"]))).toBe("2026-11-10");
    // Segunda: sexta e o ultimo dia letivo.
    expect(diaParaAvaliar("2026-11-09", {}, new Set(["2026-11-06"]))).toBe("2026-11-06");
    // Feriado nao conta como dia letivo.
    expect(diaParaAvaliar("2026-11-23", { "2026-11-20": false }, new Set(["2026-11-17"]))).toBe(
      "2026-11-17",
    );
  });

  it("sem entrega nos ultimos 3 dias letivos: nada a avaliar", () => {
    expect(diaParaAvaliar(QUA, {}, new Set(["2026-11-05"]))).toBeNull();
    const ferias = new Proxy({} as Record<string, boolean>, { get: () => false });
    expect(diaParaAvaliar(QUA, ferias, new Set())).toBeNull();
  });
});

describe("resumo", () => {
  const o = (x: Partial<OcorrenciaResumo>): OcorrenciaResumo => ({
    origem: "ALUNO",
    status: "ABERTA",
    nota: 3,
    item: "Pão com carne",
    oculta: false,
    ...x,
  });

  it("abertas da equipe, media dos alunos e pior item; ocultas nao contam", () => {
    const lista = [
      o({ origem: "EQUIPE", nota: null }),
      o({ origem: "EQUIPE", nota: null, status: "RESOLVIDA" }),
      o({ nota: 5 }),
      o({ nota: 4 }),
      o({ nota: 1, item: "Empadinha" }),
      o({ nota: 1, oculta: true }),
    ];
    expect(resumoOcorrencias(lista)).toEqual({
      abertas: 1,
      notaMedia: 3.3,
      avaliacoes: 3,
      piorItem: { item: "Empadinha", media: 1, total: 1 },
    });
    expect(notaMediaPorItem(lista).map((x) => x.item)).toEqual(["Empadinha", "Pão com carne"]);
    expect(resumoOcorrencias([])).toEqual({
      abertas: 0,
      notaMedia: null,
      avaliacoes: 0,
      piorItem: null,
    });
  });

  it("aspectos, distribuicao e leitura do JSON", () => {
    expect(contarAspectos([["Sabor", "Bebida"], ["Sabor"]])).toEqual([
      { aspecto: "Sabor", total: 2 },
      { aspecto: "Bebida", total: 1 },
    ]);
    expect(distribuicaoNotas([1, 5, 5, 3, 9])).toEqual([1, 0, 1, 0, 2]);
    expect(lerAspectos('["Sabor","x"]')).toEqual(["Sabor"]);
    expect(lerAspectos("{")).toEqual([]);
    expect(lerAspectos(null)).toEqual([]);
    expect(lerAspectos('{"a":1}')).toEqual([]);
  });
});

describe("tipo de imagem pelo conteudo", () => {
  it("reconhece JPEG, PNG e WebP pela assinatura e recusa o resto", () => {
    expect(tipoPeloConteudo(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(tipoPeloConteudo(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      "image/png",
    );
    const webp = new TextEncoder().encode("RIFF____WEBPVP8 ");
    expect(tipoPeloConteudo(webp)).toBe("image/webp");
    expect(tipoPeloConteudo(new TextEncoder().encode("<svg onload=x>"))).toBeNull();
    expect(tipoPeloConteudo(new TextEncoder().encode("GIF89a"))).toBeNull();
  });
});
