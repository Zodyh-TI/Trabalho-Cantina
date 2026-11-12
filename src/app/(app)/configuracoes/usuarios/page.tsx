import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Usuarios } from "@/components/features/Usuarios";
import { CabecalhoPagina } from "@/components/ui/CabecalhoPagina";
import { listarUsuarios } from "@/server/usuarios-service";
import { exigirSessao } from "@/server/sessao-atual";

export const metadata = { title: "Usuários" };

const FORMATO = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Gestao de usuarios. So admin: para operador a rota nem existe (404). */
export default async function PaginaUsuarios() {
  const { usuario } = await exigirSessao();
  const lista = await listarUsuarios(usuario);
  if (!lista) notFound();
  return (
    <>
      <CabecalhoPagina titulo="Usuários" subtitulo="Cadastro, papéis e acesso" />
      <Link
        href="/configuracoes"
        className="focus-ring mb-4 inline-flex items-center gap-1.5 rounded text-base text-secondary hover:text-primary"
      >
        <ArrowLeft size={16} strokeWidth={1.5} aria-hidden />
        Configurações
      </Link>
      <Usuarios
        euId={usuario.id}
        usuarios={lista.map((u) => ({
          id: u.id,
          nome: u.nome,
          email: u.email,
          papel: u.papel,
          ativo: u.ativo,
          ultimoAcesso: u.ultimoAcessoEm ? FORMATO.format(u.ultimoAcessoEm) : null,
        }))}
      />
    </>
  );
}
