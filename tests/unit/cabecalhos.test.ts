import { describe, expect, it } from "vitest";
import { cabecalhosFixos, gerarNonce, politicaDeConteudo } from "@/lib/cabecalhos";

describe("cabecalhos de seguranca", () => {
  it("CSP de producao: scripts so com nonce, sem unsafe-inline nem unsafe-eval", () => {
    const nonce = gerarNonce();
    const csp = politicaDeConteudo(nonce, false);
    const scripts = csp.split("; ").find((d) => d.startsWith("script-src"))!;
    expect(scripts).toContain(`'nonce-${nonce}'`);
    expect(scripts).not.toContain("unsafe-inline");
    expect(scripts).not.toContain("unsafe-eval");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });

  it("nonce muda a cada chamada", () => {
    expect(gerarNonce()).not.toBe(gerarNonce());
    expect(gerarNonce()).toMatch(/^[A-Za-z0-9+/=]{24}$/);
  });

  it("HSTS apenas em producao; nosniff, referrer e permissions sempre", () => {
    const nomes = (prod: boolean) => cabecalhosFixos(prod).map((c) => c.key);
    expect(nomes(true)).toContain("Strict-Transport-Security");
    expect(nomes(false)).not.toContain("Strict-Transport-Security");
    for (const nome of ["X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy"]) {
      expect(nomes(false)).toContain(nome);
    }
    expect(cabecalhosFixos(false).find((c) => c.key === "Referrer-Policy")?.value).toBe(
      "strict-origin-when-cross-origin",
    );
  });
});
