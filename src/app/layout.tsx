import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lanche Escolar",
  description: "Planejamento e registro da entrega diaria de lanche.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
