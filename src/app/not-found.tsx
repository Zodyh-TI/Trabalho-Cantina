import { ArrowLeft, Compass } from "lucide-react";
import Link from "next/link";
import { SECOES } from "@/components/ui/navegacao";
import { sessaoAtual } from "@/server/sessao-atual";

export const metadata = { title: "Página não encontrada" };

/**
 * 404. Sem sessao, o proxy ja manda qualquer rota desconhecida para o login (nao
 * revela quais enderecos existem); esta tela aparece para quem esta logado ou em
 * rotas publicas inexistentes.
 */
export default async function NaoEncontrada() {
  const logado = (await sessaoAtual()) !== null;

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <section
        aria-labelledby="titulo-404"
        className="entrada-login glass w-full max-w-md rounded-panel p-8 md:p-10"
      >
        <div className="flex items-center gap-3">
          <span className="glass glass-clear flex size-11 items-center justify-center rounded-pill text-secondary">
            <Compass size={20} strokeWidth={1.5} aria-hidden />
          </span>
          <p className="text-sm text-secondary">Erro 404</p>
        </div>

        <p
          aria-hidden
          className="display mt-8 text-[88px] leading-none font-semibold tracking-[-0.04em] text-white/90 tabular"
        >
          404
        </p>
        <h1 id="titulo-404" className="mt-4 text-xl">
          Página não encontrada
        </h1>
        <p className="mt-2 text-base text-secondary">
          O endereço não existe ou foi movido. Confira o link ou volte para uma das seções.
        </p>

        <div className="mt-8 flex flex-wrap gap-2">
          <Link
            href={logado ? "/painel" : "/login"}
            className="pressable focus-ring glass glass-tint-accent glass-interativo inline-flex h-10 items-center gap-2 rounded-pill px-4 text-base font-medium text-white"
          >
            <ArrowLeft size={16} strokeWidth={1.5} aria-hidden />
            {logado ? "Voltar ao painel" : "Ir para o login"}
          </Link>
        </div>

        {logado && (
          <nav aria-label="Seções" className="mt-8 border-t border-white/8 pt-5">
            <ul className="flex flex-wrap gap-1.5">
              {SECOES.filter((s) => s.href !== "/painel").map(({ href, rotulo, icone: Icone }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="pressable focus-ring inline-flex h-8 items-center gap-1.5 rounded-pill px-3 text-sm text-secondary hover:bg-white/8 hover:text-primary"
                  >
                    <Icone size={16} strokeWidth={1.5} aria-hidden />
                    {rotulo}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </section>
    </main>
  );
}
