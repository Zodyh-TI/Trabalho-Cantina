import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

describe("parseEnv", () => {
  it("aceita configuracao minima", () => {
    const env = parseEnv({ DATABASE_URL: "file:./dev.db" });
    expect(env.NODE_ENV).toBe("development");
  });

  it("diz qual variavel falta", () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
  });

  it("rejeita pepper curto", () => {
    expect(() => parseEnv({ DATABASE_URL: "x", AUTH_PEPPER: "curto" })).toThrow(/AUTH_PEPPER/);
  });
});
