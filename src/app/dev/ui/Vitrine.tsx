"use client";

import { Bell, Plus, Search } from "lucide-react";
import { useState } from "react";
import { Avatar, Badge, EstadoVazio } from "@/components/ui/Basicos";
import { Button, IconButton } from "@/components/ui/Button";
import { Dock } from "@/components/ui/Dock";
import { CabecalhoPainel, GlassPanel } from "@/components/ui/GlassPanel";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Segmented } from "@/components/ui/Segmented";
import { Seletor } from "@/components/ui/Seletor";
import { Skeleton } from "@/components/ui/Skeleton";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { TopNav } from "@/components/ui/TopNav";
import { ComparacaoVidro } from "./ComparacaoVidro";

/** Todos os componentes de components/ui com seus estados. Apenas em desenvolvimento. */
export function Vitrine() {
  const [visao, setVisao] = useState<"semana" | "mes">("semana");
  const [modal, setModal] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [tremer, setTremer] = useState(0);
  const [lanche, setLanche] = useState<string | null>(null);
  const [repetir, setRepetir] = useState(true);
  const { avisar } = useToast();

  return (
    <div className="min-h-dvh px-4 pt-6 pb-28 md:pl-28">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl">Componentes</h1>
            <p className="text-base text-secondary">
              Vitrine do design system. Só em desenvolvimento.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <IconButton rotulo="Buscar">
              <Search size={16} strokeWidth={1.5} />
            </IconButton>
            <IconButton rotulo="Notificações" className="relative">
              <Bell size={16} strokeWidth={1.5} />
              <span className="absolute top-2 right-2.5 size-1.5 rounded-pill bg-danger" />
            </IconButton>
            <Avatar nome="Luis Caetano" />
          </div>
        </header>

        <ComparacaoVidro />

        <TopNav className="hidden self-center md:block" />
        <Dock />

        <GlassPanel className="flex flex-col gap-4 p-6">
          <CabecalhoPainel
            titulo="Botões"
            legenda="Hover, press, foco, desabilitado e carregamento."
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button variante="primario" icone={<Plus size={16} strokeWidth={1.5} />}>
              Gerar semana
            </Button>
            <Button>Vidro</Button>
            <Button variante="fantasma">Fantasma</Button>
            <Button variante="perigo">Cancelar entrega</Button>
            <Button disabled>Desabilitado</Button>
            <Button
              variante="primario"
              carregando={carregando}
              onClick={() => {
                setCarregando(true);
                window.setTimeout(() => setCarregando(false), 1500);
              }}
            >
              Entrar
            </Button>
            <Button tamanho="sm">Pequeno</Button>
          </div>
        </GlassPanel>

        <GlassPanel className="flex flex-col gap-4 p-6">
          <CabecalhoPainel titulo="Controle segmentado e etiquetas" />
          <Segmented
            rotulo="Visão"
            valor={visao}
            onChange={setVisao}
            opcoes={[
              { valor: "semana", rotulo: "Semana" },
              { valor: "mes", rotulo: "Mês" },
            ]}
          />
          <div className="flex flex-wrap gap-2">
            <Badge>Planejada</Badge>
            <Badge tom="sucesso">Entregue</Badge>
            <Badge tom="perigo">Cancelada</Badge>
            <Badge tom="destaque">Hoje</Badge>
          </div>
        </GlassPanel>

        <GlassPanel superficie="forte" className="grid gap-6 p-6 md:grid-cols-2">
          <div className="flex flex-col gap-4">
            <CabecalhoPainel titulo="Campos" legenda="Superfície forte para formulários." />
            <Input rotulo="E-mail" type="email" placeholder="nome@escola.edu.br" />
            <Input rotulo="Senha" type="password" dica="Mínimo de 8 caracteres." />
            <Input rotulo="Somente leitura" readOnly defaultValue="luiscae@ifsp.edu.br" />
            <Input rotulo="Com erro" erro={erro} tremer={tremer} defaultValue="valor inválido" />
            <Button
              tamanho="sm"
              className="self-start"
              onClick={() => {
                setErro("E-mail ou senha incorretos.");
                setTremer((n) => n + 1);
              }}
            >
              Simular erro
            </Button>
          </div>
          <div className="flex flex-col gap-4">
            <CabecalhoPainel titulo="Seletor e interruptor" />
            <Seletor
              rotulo="Lanche de quarta"
              valor={lanche}
              onChange={setLanche}
              opcoes={[
                {
                  valor: "carne",
                  rotulo: "Pão com carne",
                  desabilitado: true,
                  dica: "Usado na segunda (02/11)",
                },
                { valor: "frango", rotulo: "Pão com frango" },
                { valor: "queijo", rotulo: "Pão com queijo e presunto" },
                { valor: "empadinha", rotulo: "Empadinha" },
              ]}
            />
            <Switch
              rotulo="Permitir repetir biscoito"
              descricao="Terça e quinta podem ter o mesmo biscoito."
              marcado={repetir}
              onChange={setRepetir}
            />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-16 w-full" />
            </div>
          </div>
        </GlassPanel>

        <GlassPanel superficie="forte">
          <EstadoVazio
            frase="Nenhuma entrega planejada para esta semana."
            acao={<Button variante="primario">Gerar semana</Button>}
          />
        </GlassPanel>

        <div className="flex flex-wrap gap-3">
          <Button onClick={() => setModal(true)}>Abrir modal</Button>
          <Button onClick={() => avisar("Semana salva.", "sucesso")}>Aviso de sucesso</Button>
          <Button onClick={() => avisar("Não foi possível salvar. Tente de novo.", "erro")}>
            Aviso de erro
          </Button>
        </div>
      </div>

      <Modal
        aberto={modal}
        onFechar={() => setModal(false)}
        titulo="Cancelar entrega"
        descricao="A entrega de sexta (06/11) ficará marcada como cancelada."
        rodape={
          <>
            <Button variante="fantasma" onClick={() => setModal(false)}>
              Voltar
            </Button>
            <Button variante="perigo" onClick={() => setModal(false)}>
              Cancelar entrega
            </Button>
          </>
        }
      >
        <Input rotulo="Observação" placeholder="Opcional" />
      </Modal>
    </div>
  );
}
