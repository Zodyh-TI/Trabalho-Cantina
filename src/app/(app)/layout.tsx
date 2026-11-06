import { AppShell } from "@/components/features/shell/AppShell";
import { db } from "@/lib/db";
import { notificacoesDoUsuario } from "@/server/consultas";
import { exigirSessao } from "@/server/sessao-atual";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const { usuario } = await exigirSessao();
  // A troca de senha obrigatoria e imposta no proxy; aqui so as Server Actions a reforcam.
  const [notificacoes, itens] = await Promise.all([
    notificacoesDoUsuario(),
    db.item.findMany({
      where: { ativo: true },
      select: { id: true, nome: true, categoria: true },
      orderBy: { nome: "asc" },
    }),
  ]);

  return (
    <AppShell
      usuario={{ nome: usuario.nome, email: usuario.email }}
      notificacoes={notificacoes}
      itensBusca={itens}
    >
      {children}
    </AppShell>
  );
}
