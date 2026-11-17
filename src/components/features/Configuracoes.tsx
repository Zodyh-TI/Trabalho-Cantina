"use client";

import { ProntuariosConfig } from "./ProntuariosConfig";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { CabecalhoPagina } from "@/components/ui/CabecalhoPagina";
import { CabecalhoPainel } from "@/components/ui/GlassPanel";
import { Input } from "@/components/ui/Input";
import { Segmented } from "@/components/ui/Segmented";
import {
  AnoLetivoForm,
  AvaliacaoQr,
  GeraisForm,
  type DadosAnoLetivo,
  type DadosGerais,
} from "./ConfiguracoesGerais";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import type { OpcoesRegras } from "@/domain/menu-rules";
import { aplicarTema, type Tema } from "@/lib/tema";
import {
  atualizarPerfilAcao,
  definirTemaAcao,
  salvarRegrasAcao,
  trocarSenhaAcao,
} from "@/server/actions/negocio";

export interface ConfiguracoesProps {
  usuario: {
    nome: string;
    email: string;
    papel: "ADMIN" | "OPERADOR";
    deveTrocarSenha: boolean;
    tema: Tema;
  };
  regras: OpcoesRegras;
  /** So para admin (null para operador). */
  anoLetivo?: DadosAnoLetivo | null;
  gerais?: DadosGerais | null;
  /** Link publico da avaliacao (so admin). */
  linkAvaliacao?: string | null;
  /** Formato e lista de prontuarios da avaliacao (so admin). */
  prontuarios?: { padrao: string; total: number } | null;
  /** Botao que reabre as preferencias de cookies. */
  preferenciasCookies?: React.ReactNode;
}

const PAPEL = { ADMIN: "Administrador", OPERADOR: "Operador" } as const;

export function Configuracoes({
  usuario,
  regras,
  anoLetivo = null,
  gerais = null,
  linkAvaliacao = null,
  prontuarios = null,
  preferenciasCookies,
}: ConfiguracoesProps) {
  return (
    <>
      <CabecalhoPagina
        titulo="Configurações"
        subtitulo="Perfil, senha, regras do cardápio e cookies"
      />
      {usuario.deveTrocarSenha && (
        <p
          role="alert"
          className="mb-4 rounded-card border border-danger/40 bg-danger/12 px-4 py-3 text-base text-danger-text"
        >
          Troque a senha inicial antes de continuar.
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Perfil usuario={usuario} />
        <TrocarSenha />
        <Aparencia tema={usuario.tema} />
        {usuario.papel === "ADMIN" && <AnoLetivoForm ano={anoLetivo} />}
        {usuario.papel === "ADMIN" && gerais && <GeraisForm dados={gerais} />}
        {usuario.papel === "ADMIN" && linkAvaliacao && <AvaliacaoQr link={linkAvaliacao} />}
        {usuario.papel === "ADMIN" && prontuarios && (
          <ProntuariosConfig padrao={prontuarios.padrao} total={prontuarios.total} />
        )}
        {usuario.papel === "ADMIN" && (
          <section
            aria-labelledby="titulo-usuarios"
            className="surface-strong flex flex-col gap-4 rounded-panel p-6"
          >
            <CabecalhoPainel
              id="titulo-usuarios"
              titulo="Usuários"
              legenda="Cadastre pessoas, defina papéis e gere senhas temporárias."
            />
            <Link
              href="/configuracoes/usuarios"
              className="pressable focus-ring glass glass-interativo inline-flex h-10 w-max items-center rounded-pill px-4 text-base font-medium text-primary"
            >
              Gerenciar usuários
            </Link>
          </section>
        )}
        <Regras regras={regras} admin={usuario.papel === "ADMIN"} />
        <section
          aria-labelledby="titulo-cookies"
          className="surface-strong flex flex-col gap-4 rounded-panel p-6"
        >
          <CabecalhoPainel
            id="titulo-cookies"
            titulo="Cookies"
            legenda="Escolha quais cookies opcionais o sistema pode usar."
          />
          <div className="flex flex-wrap items-center gap-2">
            {preferenciasCookies}
            <Link
              href="/cookies"
              className="focus-ring rounded text-base text-secondary underline underline-offset-2 hover:text-primary"
            >
              Política de cookies
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}

const OPCOES_TEMA: Array<{ valor: Tema; rotulo: string }> = [
  { valor: "SISTEMA", rotulo: "Sistema" },
  { valor: "CLARO", rotulo: "Claro" },
  { valor: "ESCURO", rotulo: "Escuro" },
];

function Aparencia({ tema: inicial }: { tema: Tema }) {
  const { avisar } = useToast();
  const [tema, setTema] = useState<Tema>(inicial);
  const escolher = async (novo: Tema) => {
    setTema(novo);
    aplicarTema(novo);
    const r = await definirTemaAcao({ tema: novo }).catch(() => ({ ok: false }));
    if (!r.ok) avisar("Não foi possível salvar o tema.", "erro");
  };
  return (
    <section
      aria-labelledby="titulo-aparencia"
      className="surface-strong flex flex-col gap-4 rounded-panel p-6"
    >
      <CabecalhoPainel
        id="titulo-aparencia"
        titulo="Aparência"
        legenda="Sistema segue a configuração do aparelho."
      />
      <Segmented rotulo="Tema" opcoes={OPCOES_TEMA} valor={tema} onChange={escolher} />
    </section>
  );
}

function Perfil({ usuario }: { usuario: ConfiguracoesProps["usuario"] }) {
  const router = useRouter();
  const { avisar } = useToast();
  const [erro, setErro] = useState<string | null>(null);
  const [tremer, setTremer] = useState(0);
  const [pendente, iniciar] = useTransition();

  const salvar = (formulario: FormData) =>
    iniciar(async () => {
      const r = await atualizarPerfilAcao({ nome: formulario.get("nome") });
      if (r.ok) {
        setErro(null);
        avisar("Perfil salvo.", "sucesso");
        router.refresh();
      } else {
        setErro(r.erro);
        setTremer((n) => n + 1);
      }
    });

  return (
    <section aria-labelledby="titulo-perfil" className="surface-strong rounded-panel p-6">
      <CabecalhoPainel id="titulo-perfil" titulo="Perfil" legenda={PAPEL[usuario.papel]} />
      <form action={salvar} className="mt-4 flex flex-col gap-4">
        <Input
          rotulo="Nome"
          name="nome"
          defaultValue={usuario.nome}
          autoComplete="name"
          maxLength={80}
          erro={erro}
          tremer={tremer}
        />
        <Input
          rotulo="E-mail"
          defaultValue={usuario.email}
          readOnly
          dica="O e-mail não pode ser alterado."
        />
        <Button type="submit" className="self-start" carregando={pendente}>
          Salvar perfil
        </Button>
      </form>
    </section>
  );
}

function TrocarSenha() {
  const { avisar } = useToast();
  const router = useRouter();
  const formulario = useRef<HTMLFormElement>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [tremer, setTremer] = useState(0);
  const [pendente, iniciar] = useTransition();

  const salvar = (dados: FormData) =>
    iniciar(async () => {
      const r = await trocarSenhaAcao({
        atual: dados.get("atual"),
        nova: dados.get("nova"),
        confirmacao: dados.get("confirmacao"),
      });
      if (r.ok) {
        setErro(null);
        formulario.current?.reset();
        avisar(r.mensagem ?? "Senha alterada.", "sucesso");
        router.refresh();
      } else {
        setErro(r.erro);
        setTremer((n) => n + 1);
      }
    });

  return (
    <section aria-labelledby="titulo-senha" className="surface-strong rounded-panel p-6">
      <CabecalhoPainel
        id="titulo-senha"
        titulo="Trocar senha"
        legenda="Mínimo de 8 caracteres. Senhas muito comuns são recusadas."
      />
      <form ref={formulario} action={salvar} className="mt-4 flex flex-col gap-4">
        <Input
          rotulo="Senha atual"
          name="atual"
          type="password"
          autoComplete="current-password"
          required
        />
        <Input
          rotulo="Nova senha"
          name="nova"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
        />
        <Input
          rotulo="Confirmar nova senha"
          name="confirmacao"
          type="password"
          autoComplete="new-password"
          required
          erro={erro}
          tremer={tremer}
        />
        <Button type="submit" className="self-start" carregando={pendente}>
          Trocar senha
        </Button>
      </form>
    </section>
  );
}

function Regras({ regras, admin }: { regras: OpcoesRegras; admin: boolean }) {
  const router = useRouter();
  const { avisar } = useToast();
  const [valores, setValores] = useState(regras);
  const [pendente, iniciar] = useTransition();

  const alterar = (chave: keyof OpcoesRegras, valor: boolean) => {
    const novos = { ...valores, [chave]: valor };
    setValores(novos);
    iniciar(async () => {
      const r = await salvarRegrasAcao(novos);
      if (r.ok) {
        avisar("Regras salvas.", "sucesso");
        router.refresh();
      } else {
        setValores(valores);
        avisar(r.erro, "erro");
      }
    });
  };

  return (
    <section
      aria-labelledby="titulo-regras"
      className="surface-strong flex flex-col gap-5 rounded-panel p-6"
    >
      <CabecalhoPainel
        id="titulo-regras"
        titulo="Regras opcionais do cardápio"
        legenda={
          admin
            ? "As regras R1 a R7 são fixas. Estas valem para todo o cardápio."
            : "Apenas administradores alteram estas regras."
        }
      />
      <Switch
        rotulo="Permitir repetir biscoito"
        descricao="Terça e quinta podem ter o mesmo biscoito."
        marcado={valores.permitirRepetirBiscoito}
        onChange={(v) => alterar("permitirRepetirBiscoito", v)}
        desabilitado={!admin || pendente}
      />
      <Switch
        rotulo="Permitir repetir bebida"
        descricao="A mesma bebida pode aparecer mais de uma vez na semana."
        marcado={valores.permitirRepetirBebida}
        onChange={(v) => alterar("permitirRepetirBebida", v)}
        desabilitado={!admin || pendente}
      />
      <p className="text-sm text-secondary">
        O gerador automático evita repetições sempre que possível.
      </p>
    </section>
  );
}
