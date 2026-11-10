// Garante que chaves e segredos ficam so no servidor.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return nome === "generated" ? [] : arquivos(caminho);
    return /\.(ts|tsx)$/.test(nome) ? [caminho] : [];
  });
}

const fontes = arquivos("src").map((f) => ({ f, texto: readFileSync(f, "utf8") }));
const cliente = fontes.filter(({ texto }) => /^\s*["']use client["']/.test(texto));

describe("segredos", () => {
  it("nenhuma variavel NEXT_PUBLIC_ (iria para o navegador)", () => {
    expect(fontes.filter(({ texto }) => texto.includes("NEXT_PUBLIC_")).map((x) => x.f)).toEqual(
      [],
    );
  });

  it("componentes de cliente nao leem process.env alem de NODE_ENV", () => {
    const usos = cliente.flatMap(({ f, texto }) =>
      [...texto.matchAll(/process\.env\.(\w+)/g)]
        .map((m) => m[1])
        .filter((nome) => nome !== "NODE_ENV")
        .map((nome) => `${f}: ${nome}`),
    );
    expect(usos).toEqual([]);
  });

  it("componentes de cliente nao importam modulos de servidor", () => {
    const proibidos =
      /^import\s+(?!type\s)[^;]*from\s+["'](@\/lib\/(env|db|session|senha|auth|rate-limit|auditoria)|@\/server\/(?!actions\/)[^"']+|server-only)["']/m;
    // Imports so de tipo sao apagados na compilacao e nao levam codigo ao navegador.
    expect(cliente.filter(({ texto }) => proibidos.test(texto)).map((x) => x.f)).toEqual([]);
  });

  it("modulos com segredos sao marcados server-only", () => {
    for (const f of ["src/lib/env.ts", "src/lib/db.ts", "src/lib/session.ts", "src/lib/auth.ts"]) {
      expect(readFileSync(f, "utf8"), f).toMatch(/import\s+["']server-only["']/);
    }
  });
});
