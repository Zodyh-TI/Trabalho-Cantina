"use client";

/** Ultimo recurso quando o layout raiz falha. Sem detalhes tecnicos para o usuario. */
export default function ErroGlobal({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="pt-BR">
      <body
        style={{
          background: "#141518",
          color: "rgba(255,255,255,0.95)",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <main style={{ maxWidth: 360, margin: "20vh auto", padding: 24 }}>
          <h1 style={{ fontSize: 28, margin: 0 }}>Não foi possível carregar</h1>
          <p style={{ color: "rgba(255,255,255,0.62)" }}>Tente de novo em alguns instantes.</p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: 16,
              height: 40,
              padding: "0 16px",
              borderRadius: 999,
              border: 0,
              background: "#2a6fdd",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            Tentar de novo
          </button>
        </main>
      </body>
    </html>
  );
}
