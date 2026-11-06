import { describe, expect, it } from "vitest";
import {
  VERSAO_POLITICA,
  interpretarConsentimento,
  interpretarPreferencias,
  lerPreferencias,
  podeUsar,
} from "@/lib/cookies";

const codificar = (v: unknown) => encodeURIComponent(JSON.stringify(v));
const valido = (funcional: boolean) =>
  codificar({
    versao: VERSAO_POLITICA,
    data: "2026-11-06T12:00:00Z",
    categorias: { funcional, analitico: false },
  });

describe("consentimento", () => {
  it("sem cookie, valor invalido ou versao antiga equivalem a sem escolha", () => {
    expect(interpretarConsentimento(undefined)).toBeNull();
    expect(interpretarConsentimento("lixo")).toBeNull();
    expect(
      interpretarConsentimento(
        codificar({ versao: VERSAO_POLITICA - 1, data: "x", categorias: {} }),
      ),
    ).toBeNull();
  });

  it("categorias ausentes contam como recusadas", () => {
    const c = interpretarConsentimento(codificar({ versao: VERSAO_POLITICA, data: "x" }));
    expect(c?.categorias).toEqual({ funcional: false, analitico: false });
  });

  it("necessarios sempre podem; opcionais so com consentimento", () => {
    expect(podeUsar("necessario", null)).toBe(true);
    expect(podeUsar("funcional", null)).toBe(false);
    expect(podeUsar("funcional", interpretarConsentimento(valido(true)))).toBe(true);
    expect(podeUsar("analitico", interpretarConsentimento(valido(true)))).toBe(false);
  });

  it("preferencias so valem com consentimento funcional e sao saneadas", () => {
    const prefs = codificar({ visao: "mes", ultimaAba: "BEBIDA" });
    expect(lerPreferencias(prefs, valido(true))).toEqual({ visao: "mes", ultimaAba: "BEBIDA" });
    expect(lerPreferencias(prefs, valido(false))).toEqual({});
    expect(lerPreferencias(prefs, "")).toEqual({});
    expect(interpretarPreferencias(codificar({ visao: "ano" }))).toEqual({
      visao: undefined,
      ultimaAba: undefined,
    });
    expect(interpretarPreferencias("%%%")).toEqual({});
  });
});
