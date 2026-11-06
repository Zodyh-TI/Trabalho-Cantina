import { notFound } from "next/navigation";
import { Vitrine } from "./Vitrine";

export const metadata = { title: "Componentes" };

export default function PaginaComponentes() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Vitrine />;
}
