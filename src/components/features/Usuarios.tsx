"use client";

import { Check, Copy, KeyRound, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/Basicos";
import { Button } from "@/components/ui/Button";
import { CabecalhoPainel } from "@/components/ui/GlassPanel";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Segmented } from "@/components/ui/Segmented";
import { useToast } from "@/components/ui/Toast";
import { alterarUsuarioAcao, criarUsuarioAcao, gerarNovaSenhaAcao } from "@/server/actions/negocio";

type Papel = "ADMIN" | "OPERADOR";

export interface UsuarioLinha {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  ativo: boolean;
  ultimoAcesso: string | null;
}

const PAPEIS: Array<{ valor: Papel; rotulo: string }> = [
  { valor: "OPERADOR", rotulo: "Operador" },
  { valor: "ADMIN", rotulo: "Admin" },
];
const NOME_PAPEL: Record<Papel, string> = { ADMIN: "Admin", OPERADOR: "Operador" };

/** Secao Usuarios (so admin): lista, cadastro com senha temporaria e acoes por linha. */
export function Usuarios({ usuarios, euId }: { usuarios: UsuarioLinha[]; euId: string }) {
  const router = useRouter();
  const { avisar } = useToast();
  const [novo, setNovo] = useState(false);
  const [senha, setSenha] = useState<{ nome: string; senha: string } | null>(null);
  const [pendente, iniciar] = useTransition();

  const executar = (
    acao: () => Promise<{
      ok: boolean;
      erro?: string;
      mensagem?: string;
      senhaTemporaria?: string;
    }>,
    nome: string,
  ) =>
    iniciar(async () => {
      const r = await acao();
      if (!r.ok) {
        avisar(r.erro ?? "Não foi possível concluir.", "erro");
        return;
      }
      if (r.senhaTemporaria) setSenha({ nome, senha: r.senhaTemporaria });
      else if (r.mensagem) avisar(r.mensagem, "sucesso");
      router.refresh();
    });

  return (
    <section
      aria-labelledby="titulo-usuarios"
      className="surface-strong flex flex-col gap-4 rounded-panel p-6 lg:col-span-2"
    >
      <CabecalhoPainel
        id="titulo-usuarios"
        titulo="Usuários"
        legenda="Quem acessa o sistema. Operadores não veem esta seção."
        acao={
          <Button icone={<Plus size={16} strokeWidth={1.5} />} onClick={() => setNovo(true)}>
            Novo usuário
          </Button>
        }
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-base">
          <thead className="text-sm text-secondary">
            <tr className="border-b border-line">
              <th className="py-2 pr-3 font-medium">Nome</th>
              <th className="py-2 pr-3 font-medium">E-mail</th>
              <th className="py-2 pr-3 font-medium">Papel</th>
              <th className="py-2 pr-3 font-medium">Último acesso</th>
              <th className="py-2 pr-3 font-medium">Situação</th>
              <th className="py-2 font-medium">
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.id} className="border-b border-line last:border-0">
                <td className="py-2.5 pr-3">{u.nome}</td>
                <td className="py-2.5 pr-3 text-secondary">{u.email}</td>
                <td className="py-2.5 pr-3">
                  <Segmented
                    tamanho="sm"
                    rotulo={`Papel de ${u.nome}`}
                    opcoes={PAPEIS}
                    valor={u.papel}
                    onChange={(papel) =>
                      executar(() => alterarUsuarioAcao({ id: u.id, papel }), u.nome)
                    }
                  />
                </td>
                <td className="py-2.5 pr-3 tabular text-secondary">{u.ultimoAcesso ?? "Nunca"}</td>
                <td className="py-2.5 pr-3">
                  <Badge tom={u.ativo ? "sucesso" : "neutro"}>
                    {u.ativo ? "Ativo" : "Inativo"}
                  </Badge>
                </td>
                <td className="py-2.5">
                  <div className="flex justify-end gap-2">
                    <Button
                      variante="fantasma"
                      tamanho="sm"
                      icone={<KeyRound size={14} strokeWidth={1.5} />}
                      disabled={pendente}
                      onClick={() => executar(() => gerarNovaSenhaAcao({ id: u.id }), u.nome)}
                    >
                      Nova senha
                    </Button>
                    {u.id !== euId && (
                      <Button
                        variante={u.ativo ? "perigo" : "vidro"}
                        tamanho="sm"
                        disabled={pendente}
                        onClick={() =>
                          executar(() => alterarUsuarioAcao({ id: u.id, ativo: !u.ativo }), u.nome)
                        }
                      >
                        {u.ativo ? "Desativar" : "Reativar"}
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <NovoUsuario
        aberto={novo}
        onFechar={() => setNovo(false)}
        aoCriar={(nome, senhaTemporaria) => {
          setNovo(false);
          setSenha({ nome, senha: senhaTemporaria });
          router.refresh();
        }}
      />
      <SenhaTemporaria dados={senha} onFechar={() => setSenha(null)} />
    </section>
  );
}

function NovoUsuario({
  aberto,
  onFechar,
  aoCriar,
}: {
  aberto: boolean;
  onFechar: () => void;
  aoCriar: (nome: string, senha: string) => void;
}) {
  const [papel, setPapel] = useState<Papel>("OPERADOR");
  const [erro, setErro] = useState<string | null>(null);
  const [tremer, setTremer] = useState(0);
  const [pendente, iniciar] = useTransition();

  const enviar = (formulario: FormData) =>
    iniciar(async () => {
      const nome = String(formulario.get("nome") ?? "");
      const r = await criarUsuarioAcao({ nome, email: formulario.get("email"), papel });
      if (r.ok && r.senhaTemporaria) {
        setErro(null);
        aoCriar(nome.trim(), r.senhaTemporaria);
      } else {
        setErro(r.ok ? "Não foi possível concluir." : r.erro);
        setTremer((n) => n + 1);
      }
    });

  return (
    <Modal
      aberto={aberto}
      onFechar={onFechar}
      titulo="Novo usuário"
      descricao="A senha temporária aparece uma única vez. A pessoa troca no primeiro acesso."
      largura="sm"
    >
      <form action={enviar} className="flex flex-col gap-4">
        <Input rotulo="Nome" name="nome" autoComplete="off" required maxLength={80} />
        <Input
          rotulo="E-mail"
          name="email"
          type="email"
          autoComplete="off"
          required
          maxLength={120}
          erro={erro}
          tremer={tremer}
        />
        <div className="flex flex-col gap-1.5">
          <span className="text-sm text-secondary">Papel</span>
          <Segmented rotulo="Papel" opcoes={PAPEIS} valor={papel} onChange={setPapel} />
          <span className="text-sm text-secondary">
            {papel === "ADMIN"
              ? "Admin faz tudo, inclusive usuários e ano letivo."
              : "Operador registra entregas, recebimentos e ocorrências e planeja o cardápio."}
          </span>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variante="fantasma" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" carregando={pendente}>
            Cadastrar
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function SenhaTemporaria({
  dados,
  onFechar,
}: {
  dados: { nome: string; senha: string } | null;
  onFechar: () => void;
}) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    if (!dados) return;
    await navigator.clipboard.writeText(dados.senha).catch(() => undefined);
    setCopiado(true);
  };
  return (
    <Modal
      aberto={dados !== null}
      onFechar={() => {
        setCopiado(false);
        onFechar();
      }}
      titulo="Senha temporária"
      descricao={dados ? `Entregue a ${dados.nome}. Ela não será mostrada de novo.` : undefined}
      largura="sm"
    >
      <div className="flex items-center gap-2">
        <code
          data-testid="senha-temporaria"
          className="inset-fill flex-1 rounded-[12px] px-3 py-2 font-mono text-md tracking-wide tabular"
        >
          {dados?.senha}
        </code>
        <Button
          variante="vidro"
          icone={
            copiado ? <Check size={16} strokeWidth={1.5} /> : <Copy size={16} strokeWidth={1.5} />
          }
          onClick={copiar}
        >
          {copiado ? "Copiada" : "Copiar"}
        </Button>
      </div>
    </Modal>
  );
}

export { NOME_PAPEL };
