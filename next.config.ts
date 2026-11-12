import type { NextConfig } from "next";
import { cabecalhosFixos } from "./src/lib/cabecalhos";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Ocorrencias aceitam ate 3 fotos de 5 MB.
  experimental: { serverActions: { bodySizeLimit: "16mb" } },
  // Os testes ponta a ponta usam uma pasta propria: rodam mesmo com um `next dev` aberto.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Sem mapas de codigo-fonte publicos em producao.
  productionBrowserSourceMaps: false,
  serverExternalPackages: [
    "@node-rs/argon2",
    "@libsql/client",
    "@prisma/adapter-libsql",
    "@react-pdf/renderer",
    "sharp",
  ],
  // A aba Fornecedores virou Estoque (v2): os fornecedores ficam dentro de Estoque.
  async redirects() {
    return [
      { source: "/fornecedores", destination: "/estoque", statusCode: 301 },
      { source: "/fornecedores/:resto*", destination: "/estoque", statusCode: 301 },
    ];
  },
  async headers() {
    return [
      {
        source: "/:caminho*",
        headers: cabecalhosFixos(process.env.NODE_ENV === "production"),
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
