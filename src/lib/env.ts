import "server-only";
import { z } from "zod";
import { chaveValida } from "./prontuario-cripto";

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().min(1, "DATABASE_URL e obrigatoria"),
    AUTH_PEPPER: z.string().min(16, "AUTH_PEPPER precisa de pelo menos 16 caracteres").optional(),
    APP_ORIGIN: z.url("APP_ORIGIN precisa ser uma URL").optional(),
    /** Segredo do HMAC do prontuario da avaliacao (regra de uma avaliacao por dia). */
    PRONTUARIO_PEPPER: z
      .string()
      .min(32, "PRONTUARIO_PEPPER precisa de pelo menos 32 caracteres")
      .optional(),
    /** Chave AES-256-GCM do prontuario: 32 bytes em base64. */
    PRONTUARIO_KEY: z
      .string()
      .refine(chaveValida, "PRONTUARIO_KEY precisa ser 32 bytes em base64")
      .optional(),
  })
  .superRefine((e, ctx) => {
    // Em producao a avaliacao com prontuario nao funciona sem os dois segredos.
    if (e.NODE_ENV !== "production") return;
    for (const nome of ["PRONTUARIO_PEPPER", "PRONTUARIO_KEY"] as const) {
      if (!e[nome])
        ctx.addIssue({
          code: "custom",
          path: [nome],
          message: `${nome} e obrigatoria em producao`,
        });
    }
  });

export type Env = z.infer<typeof schema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const faltando = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Variaveis de ambiente invalidas: ${faltando}`);
  }
  return result.data;
}

let cached: Env | undefined;

export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
