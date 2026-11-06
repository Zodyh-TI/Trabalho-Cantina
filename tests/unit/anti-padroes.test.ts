// Varre o codigo atras de padroes proibidos pelo guia de design.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function arquivos(dir: string, extensoes: string[]): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) {
      return nome === "generated" ? [] : arquivos(caminho, extensoes);
    }
    return extensoes.some((e) => nome.endsWith(e)) ? [caminho] : [];
  });
}

const fontes = [
  ...arquivos("src", [".ts", ".tsx", ".css"]),
  ...arquivos("prisma", [".ts", ".prisma"]),
  ...arquivos("tests", [".ts"]).filter((f) => !f.endsWith("anti-padroes.test.ts")),
  "README.md",
].filter((f) => {
  try {
    return statSync(f).isFile();
  } catch {
    return false;
  }
});

const ocorrencias = (padrao: RegExp) =>
  fontes.flatMap((f) =>
    readFileSync(f, "utf8")
      .split("\n")
      .map((linha, i) => (padrao.test(linha) ? `${f}:${i + 1}: ${linha.trim()}` : null))
      .filter((x): x is string => x !== null),
  );

describe("anti-padroes", () => {
  it("nenhum emoji em codigo, testes ou documentacao", () => {
    expect(ocorrencias(/\p{Extended_Pictographic}/u)).toEqual([]);
  });

  it("nenhuma transicao em all", () => {
    expect(ocorrencias(/transition:\s*all|transition-all\b/)).toEqual([]);
  });

  it("nenhum icone de brilho, robo ou varinha", () => {
    // Identificadores em listas de import ou tags JSX ("Botões" nao conta).
    expect(ocorrencias(/(^|[\s{,<])(Sparkles?|Bot|Wand2?|WandSparkles|Stars)(?=[\s,}/>])/)).toEqual(
      [],
    );
  });

  it("nenhum gradiente roxo ou texto com gradiente", () => {
    expect(ocorrencias(/from-(purple|violet|fuchsia|pink)|bg-clip-text|text-transparent/)).toEqual(
      [],
    );
  });

  it("nenhuma animacao de width, height ou top via CSS", () => {
    expect(
      ocorrencias(/transition(-property)?:\s*(width|height|top)\b|transition-\[(width|height|top)/),
    ).toEqual([]);
  });
});
