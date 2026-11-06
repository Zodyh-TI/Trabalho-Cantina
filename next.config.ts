import type { NextConfig } from "next";
import { cabecalhosFixos } from "./src/lib/cabecalhos";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@node-rs/argon2", "@libsql/client", "@prisma/adapter-libsql"],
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
