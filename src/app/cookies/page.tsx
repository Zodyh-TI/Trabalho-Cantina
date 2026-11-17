import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { BotaoPreferenciasCookies } from "@/components/features/CookieBanner";
import { VERSAO_POLITICA } from "@/lib/cookies";

export const metadata = { title: "Política de cookies" };

const COOKIES = [
  {
    nome: "__Host-sessao",
    categoria: "Necessário",
    finalidade: "Manter o usuário conectado. Em desenvolvimento local o nome é sessao.",
    validade: "8 horas",
    consentimento: "Não",
  },
  {
    nome: "csrf",
    categoria: "Necessário",
    finalidade:
      "Proteção contra requisições forjadas em formulários fora de Server Actions. Só é criado se um formulário assim existir.",
    validade: "Sessão",
    consentimento: "Não",
  },
  {
    nome: "consentimento",
    categoria: "Necessário",
    finalidade: "Guardar a sua escolha de cookies.",
    validade: "6 meses",
    consentimento: "Não",
  },
  {
    nome: "preferencias",
    categoria: "Funcional",
    finalidade: "Lembrar a visão Semana/Mês do painel e a última aba de itens.",
    validade: "6 meses",
    consentimento: "Sim",
  },
  {
    nome: "analytics_*",
    categoria: "Analítico (desligado)",
    finalidade: "Métricas de uso, se um dia forem ativadas. Hoje nenhum é criado.",
    validade: "6 meses",
    consentimento: "Sim",
  },
];

export default function PaginaCookies() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col gap-6 px-4 py-10 md:py-16">
      <Link
        href="/painel"
        className="pressable focus-ring glass glass-interativo inline-flex h-10 w-fit items-center gap-2 rounded-pill px-4 text-base"
      >
        <ArrowLeft size={16} strokeWidth={1.5} aria-hidden />
        Voltar
      </Link>

      <header>
        <h1 className="text-xl md:text-2xl">Política de cookies</h1>
        <p className="mt-1 text-base text-secondary">
          Versão {VERSAO_POLITICA}. Segue o guia orientativo da ANPD sobre cookies e proteção de
          dados pessoais.
        </p>
      </header>

      <section className="surface-strong flex flex-col gap-4 rounded-panel p-6 text-base">
        <p>
          O sistema usa apenas cookies próprios. Os necessários mantêm a sessão e a segurança e não
          dependem de consentimento. Os funcionais e analíticos só são gravados depois da sua
          escolha, e vêm desligados.
        </p>
        <p className="text-secondary">
          Você pode aceitar, recusar ou personalizar a qualquer momento. Recusar não impede o uso do
          sistema. Ao revogar uma categoria, os cookies dela são apagados.
        </p>
        <div>
          <BotaoPreferenciasCookies variante="botao" />
        </div>
      </section>

      <section
        aria-labelledby="titulo-avaliacao"
        className="surface-strong flex flex-col gap-3 rounded-panel p-6 text-base"
      >
        <h2 id="titulo-avaliacao" className="text-md">
          Avaliação do lanche pelos alunos
        </h2>
        <p>
          A página de avaliação pede o prontuário do aluno. Ele é usado para permitir uma avaliação
          por dia e pode ser consultado pela coordenação. A página não usa cookies.
        </p>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-secondary">
          <li>
            O prontuário nunca é guardado em texto. O sistema guarda um código de verificação (para
            saber se o aluno já avaliou hoje) e uma cópia cifrada, que só a coordenação consegue
            ler.
          </li>
          <li>
            A equipe da cantina vê o prontuário mascarado (por exemplo, CJ30•••45). Relatórios em
            PDF não trazem prontuários, salvo quando a coordenação pede, e mesmo assim mascarados.
          </li>
          <li>
            O código de verificação e o do endereço de rede são apagados depois de 30 dias. A cópia
            cifrada do prontuário é apagada depois de 1 ano letivo.
          </li>
          <li>
            Avaliações feitas antes desta versão, que eram anônimas, continuam sem prontuário.
          </li>
        </ul>
      </section>

      <section aria-labelledby="titulo-tabela" className="surface-strong rounded-panel p-2 md:p-4">
        <h2 id="titulo-tabela" className="sr-only">
          Cookies usados
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-base">
            <thead>
              <tr className="text-sm text-secondary">
                <th scope="col" className="px-3 py-2 font-medium">
                  Cookie
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Categoria
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Finalidade
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Validade
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Precisa de consentimento
                </th>
              </tr>
            </thead>
            <tbody>
              {COOKIES.map((c) => (
                <tr key={c.nome} className="border-t border-tinta/8 align-top">
                  <td className="px-3 py-3">
                    <code className="rounded bg-tinta/8 px-1.5 py-0.5 text-sm">{c.nome}</code>
                  </td>
                  <td className="px-3 py-3">{c.categoria}</td>
                  <td className="px-3 py-3 text-secondary">{c.finalidade}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{c.validade}</td>
                  <td className="px-3 py-3">{c.consentimento}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
