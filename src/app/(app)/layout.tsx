import { AppShell } from "@/components/features/shell/AppShell";
import { db } from "@/lib/db";
import { notificacoesDoUsuario } from "@/server/consultas";
import { contarAlertasEstoque } from "@/server/estoque-consultas";
import { exigirSessao } from "@/server/sessao-atual";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const { usuario } = await exigirSessao();
  // A troca de senha obrigatoria e imposta no proxy; aqui so as Server Actions a reforcam.
  const [avisos, estoque, itens] = await Promise.all([
    notificacoesDoUsuario(),
    contarAlertasEstoque(),
    db.item.findMany({
      where: { ativo: true },
      select: { id: true, nome: true, categoria: true },
      orderBy: { nome: "asc" },
    }),
  ]);

  // Sino: pendencias do cardapio e alertas de estoque (reposicao, validade, vencidos).
  const notificacoes = [
    ...avisos,
    ...estoque.alertas
      .filter((a) => a.tipo !== "PERDA")
      .map((a) => ({
        id: a.id,
        texto: a.titulo ? `${a.titulo} ${a.texto}` : a.texto,
        href: "/estoque",
      })),
  ];
  return (
    <AppShell
      usuario={{ nome: usuario.nome, email: usuario.email, papel: usuario.papel }}
      notificacoes={notificacoes}
      itensBusca={itens}
    >
      {children}
    </AppShell>
  );
}
