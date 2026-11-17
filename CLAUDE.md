# Prompt Mestre — SaaS de Lanche Escolar

Transcrição em Markdown de `prompt/Prompt Mestre — SaaS de Lanche Escolar.pdf` (06/11/2026). Em caso de dúvida, o PDF é a fonte.

**v2 (11/11/2026):** as alterações de `ALTERACOES_V2.md` (PDF em `prompt-alteração/`) valem por cima deste documento; onde houver conflito, a v2 vence. O resumo do que mudou está na seção "Regras da v2" no fim deste arquivo, e as decisões em `PROGRESSO.md`.

Execute o "Plano passo a passo" fase por fase, sem parar entre fases. Ao fim de cada fase rode lint, typecheck e testes, faça um commit e siga para a próxima. Mantenha `PROGRESSO.md` atualizado.

## Contexto e objetivo

SaaS web que planeja e registra a entrega diária de lanche de uma escola, com cardápio fixo e regras semanais rígidas. Usuários: coordenação e cantina.

1. Autenticar com e-mail e senha, sessão por cookie seguro.
2. Montar o cardápio de cada semana letiva (seg a sex), bloqueando combinações inválidas.
3. Gerar automaticamente uma sugestão de semana válida, ajustável.
4. Marcar cada dia como planejado, entregue ou cancelado.
5. Manter catálogo de itens e calendário letivo (feriados e dias sem aula não recebem entrega).
6. Painel com a entrega de hoje, a semana atual e números simples.

Interface em pt-BR, datas dd/mm/aaaa, semana começa na segunda, fuso America/Sao_Paulo.

Tom: direto e funcional. Sem emojis, exclamações, frases motivacionais ou marketing. Certo: "Entrega de hoje", "Semana 45 · 03/11 a 07/11", "Este lanche já foi usado na quarta".

Login seed: `luiscae@ifsp.edu.br` / `1234`. A senha vem de variável de ambiente e é gravada apenas como hash.

## Cardápio e regras

Seg, qua, sex: 1 Lanche + 1 Bebida. Ter, qui: 1 Biscoito + 1 Bebida.

| Item                                                                                | Categoria | compativelComLanche |
| ----------------------------------------------------------------------------------- | --------- | ------------------- |
| Pão com carne, Pão com frango, Pão com queijo e presunto, Empadinha                 | LANCHE    | —                   |
| Suco de laranja, Suco de maçã, Suco de uva, Suco de uva de soja, Água de coco       | BEBIDA    | sim                 |
| Achocolatado, Vitamina                                                              | BEBIDA    | não                 |
| Maizena, Cream Cracker, Polvilho, Salgadinho de mandioca, Salgadinho de batata-doce | BISCOITO  | —                   |

- R1 Dias letivos: entrega em todo dia letivo seg-sex. Dia não letivo não tem entrega e não aceita cadastro.
- R2 Seg/qua/sex: exatamente 1 Lanche + 1 Bebida.
- R3 Ter/qui: exatamente 1 Biscoito + 1 Bebida.
- R4 Lanche não repete na semana ISO.
- R5 Bebida com compativelComLanche = false (Vitamina, Achocolatado ou qualquer bebida nova cadastrada assim) nunca no mesmo dia que um Lanche. A regra lê o campo, nunca o nome.
- R6 No máximo uma entrega por data (UNIQUE em data).
- R7 Feriado em dia de lanche: a semana tem menos lanches; R4 continua valendo; não remanejar.

Padrões configuráveis: biscoito pode repetir entre ter e qui; bebida pode repetir; o gerador evita repetições sempre que possível.

Implementação: `src/domain/menu-rules.ts` puro, com `validarSemana(entregas, calendario): Violacao[]`, `validarDia(...)`, `gerarSemana(semana, calendario, seed?)`. Violação = `{ codigo, data, mensagem }`. Roda no cliente e no servidor; nenhuma gravação se houver violação. Seletores desabilitam itens inválidos com dica ("Não pode acompanhar lanche", dia em que o lanche já foi usado). Testes Vitest de cada regra + 1.000 execuções do gerador.

## Design

Estilo "vidro fosco espacial" (visionOS / Liquid Glass) com disciplina minimalista; referência: `Inspirações visuais/Gravando 2026-10-29 113207.mp4`.

- Fundo (desde 17/11/2026, a pedido do usuário): campos de luz suaves que derivam devagar (azul, azul profundo, areia, verde-água, com granulação fina), em `src/components/ui/Fundo.tsx`, cores por token `--fundo-luz-*`. Só `transform`, ciclos de 45 a 67 s; parado com `prefers-reduced-motion`. A foto antiga em `public/bg/` fica só na vitrine `/dev/ui`.
- Barra superior em pílula centralizada (Painel, Cardápio, Itens, Calendário, Configurações); aba ativa com vidro mais claro.
- Canto superior direito: botões redondos de vidro (busca, notificações com ponto vermelho) e avatar com iniciais.
- Dock vertical à esquerda; item ativo é círculo branco sólido com ícone escuro.
- Cabeçalho: "Boa tarde, Luis" + data por extenso; à direita controle segmentado Semana/Mês e botão primário azul.
- 4 cards de métrica com ícone, número grande e micro tendência; gráfico de barras translúcidas com a barra de hoje em azul sólido; coluna "Próximas entregas"; tela Itens em grade de cards com faixa de cor suave por categoria.

Anti "cara de IA": nenhum emoji em lugar nenhum (inclusive código, commits, README); sem sparkles, robôs, varinhas, gradientes roxo-azul-rosa; sem frases de efeito; sem bordas neon, glow ou texto com gradiente. Hierarquia por tamanho, peso e espaço. Única cor de destaque: azul; vermelho e verde só para estado. Densidade de ferramenta (Linear). Estados vazios com uma frase objetiva e uma ação.

Tokens (`src/styles/tokens.css`, expostos no Tailwind): `--glass-fill rgba(255,255,255,.08)`, `--glass-fill-strong rgba(20,20,24,.55)`, `--glass-border 1px solid rgba(255,255,255,.14)`, `--glass-highlight inset 0 1px 0 rgba(255,255,255,.18)`, `--glass-blur blur(20px) saturate(140%)`, `--shadow-panel 0 8px 32px rgba(0,0,0,.25)`, `--radius-panel 24px`, `--radius-card 16px`, `--radius-pill 999px`, `--text-primary rgba(255,255,255,.95)`, `--text-secondary rgba(255,255,255,.62)`, `--accent #2F7BF6`, `--danger #E5484D`, `--success #30A46C`, espaçamento 4/8/12/16/24/32/48.

Tipografia: Inter (next/font, auto-hospedada), Inter Display nos títulos, pesos 400/500/600, corpo 500 sobre vidro. Escala 12/13/14/16/20/28/36. `tabular-nums`. Ícones Lucide, traço 1.5, 16 ou 20px, monocromáticos.

Vidro só no chrome (barra, dock, botões, cards de métrica, modais). Efeito Liquid Glass equivalente ao `expo-glass-effect` (que só funciona no iOS nativo): classe `.glass` (gradiente, saturação, aro especular, brilho interno) e componente `GlassView` com a mesma API (`glassEffectStyle`, `tintColor`, `isInteractive`). Tabelas, formulários e planejador usam `--glass-fill-strong`. Nunca empilhar dois vidros claros. Fallback sem backdrop-filter ou com `prefers-reduced-transparency: reduce`: `#1B1C20` a 92%. Contraste AA. Abaixo de 768px o dock vira barra inferior e a barra superior vira título + avatar.

## Animações

Nenhuma microinteração acima de 300ms. Exceções: entrada do login (600ms), tela de carregamento após o login (~1,4s) e transição de fluxo entre abas (2,0s, pedida pelo usuário em 10/11/2026). Motion (`motion/react`) para estado e layout, CSS para hover e press. Só transform e opacity (e filter: blur no login e no fluxo entre abas); nunca `transition: all`. Curvas: entrada/saída `cubic-bezier(0.23,1,0.32,1)`, movimento `cubic-bezier(0.77,0,0.175,1)`, molas com bounce 0-0.2. Entradas começam em `scale(0.96)` + opacity 0. Popovers com origem no gatilho. Interrompíveis. Ações frequentes não animam. `prefers-reduced-motion` mantém só fades até 150ms. Constantes em `src/lib/motion.ts` (`DUR_FAST=0.12`, `DUR_BASE=0.2`, `DUR_SLOW=0.28`, `EASE_OUT`, `EASE_IN_OUT`, `SPRING_SOFT`).

Mapa: botões hover 120ms (0.08 para 0.14), press scale 0.97 100ms/160ms; "Entrar" com spinner 16px e largura fixa; foco anel 2px accent 40% 120ms; erro tremida 6px 3 ciclos 240ms; login entra com blur 24→8 e card y 12 scale .96 600ms; login→painel: card sai (260ms), tela de carregamento com barra de progresso (1,1s, painel pré-carregado) e o conteúdo do app sobe via View Transition `entrada-app`; barra e dock entram em 700ms; logout inverso 300ms; troca de página: transição "Fluxo" (estilo Canva) de 2,0s via React `<ViewTransition>` em `src/app/(app)/template.tsx` — página antiga desliza e se dissolve na direção da aba, a nova chega do lado oposto e assenta; direção por `transitionTypes` (`tiposDeTransicao` em `navegacao.ts`); barra, dock e fundo não participam; sem `loading.tsx` no grupo (um skeleton no meio interromperia a transição); indicador de aba otimista (`use-destino.ts`); indicador ativo com layoutId (mola ~500ms, `SPRING_INDICADOR`); cards de métrica cascata 40ms e contagem 600ms; barras scaleY de baixo cascata 30ms 280ms; planejador troca de item sai para cima/entra de baixo 180ms; violação borda danger e mensagem via layout 200ms; modais scale .96→1 200/150ms, Esc fecha; toasts de baixo, empilhados 0.95 e 8px, 250ms; banner de cookies sobe 16px após 600ms, 250ms; skeleton brilho 1.4s.

Login: erro genérico "E-mail ou senha incorretos."; redirecionar para /painel só após o servidor confirmar a sessão.

## Segurança

- Argon2id (`@node-rs/argon2`) memoryCost 19456, timeCost 2, parallelism 1; pepper opcional `AUTH_PEPPER`. Verify com hash fictício quando o e-mail não existe.
- Seed lê `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD` do `.env`. Em produção recusa senha < 8 e marca `deveTrocarSenha`.
- Senhas novas: mínimo 8, bloqueio das mais comuns.
- Sessão: token de 32 bytes base64url; no banco só SHA-256. Cookie `__Host-sessao` (Path=/, Secure, HttpOnly, SameSite=Lax, Max-Age=28800); em dev `sessao` sem Secure. Nova sessão a cada login; logout apaga; renovação deslizante quando faltar < 1h. Proxy redireciona não autenticados; toda Server Action revalida.
- Rate limit: 5 falhas por e-mail+IP em 15 min, ou 20 falhas por IP somando e-mails: "Muitas tentativas. Tente novamente em mm:ss." com contagem regressiva e botão desligado (a 5ª falha já devolve o bloqueio). Tentativas durante o bloqueio não estendem a espera.
- Rotas públicas: só `/login`, `/cookies` e `/avaliacao` (v2). Todo o resto (inclusive `/dev` e endereços inexistentes) exige sessão; logado, rota inexistente mostra a 404 personalizada.
- CSRF: SameSite=Lax + verificação de Origin em toda mutação.
- Segredos só em `.env` (ignorado), `.env.example` com valores fictícios, validação Zod em `src/lib/env.ts`, `server-only`, nada de `NEXT_PUBLIC_` para segredo. gitleaks no pre-commit e no CI.
- Cabeçalhos: CSP com nonce (sem unsafe-inline em scripts), HSTS (prod), nosniff, Referrer-Policy strict-origin-when-cross-origin, frame-ancestors 'none', Permissions-Policy restritiva. Zod em toda entrada; erros genéricos; auditoria de login, logout, falha e alteração de cardápio.

## Cookies (LGPD, guia ANPD)

| Cookie          | Categoria             | Finalidade                            | Validade | Consentimento |
| --------------- | --------------------- | ------------------------------------- | -------- | ------------- |
| `__Host-sessao` | Necessário            | Manter o usuário logado               | 8 horas  | Não           |
| `csrf`          | Necessário            | Proteção contra requisições forjadas  | Sessão   | Não           |
| `consentimento` | Necessário            | Guardar a escolha de cookies          | 6 meses  | Não           |
| `preferencias`  | Funcional             | Lembrar visão Semana/Mês e última aba | 6 meses  | Sim           |
| `analytics_*`   | Analítico (desligado) | Métricas de uso                       | 6 meses  | Sim           |

Banner com "Aceitar todos", "Recusar opcionais", "Personalizar" de mesmo peso; nada opcional antes da escolha; `consentimento` guarda `{ versao, data, categorias }`; nova versão reabre o banner; página `/cookies` e link "Preferências de cookies" no rodapé e em Configurações. Utilitário único `src/lib/cookies.ts` (`lerConsentimento`, `gravarConsentimento`, `podeUsar`).

## Stack

Next.js App Router + React + TypeScript strict; Tailwind + tokens; Motion; Prisma (SQLite dev, PostgreSQL prod); auth própria; Zod; lucide-react; gráficos SVG próprios; Vitest + Playwright; ESLint, Prettier, `tsc --noEmit`, gitleaks.

Modelos: Usuario, Sessao, Item, DiaLetivo, Entrega, TentativaLogin, Auditoria, Configuracao, Fornecedor, Compra, AnoLetivo, Recebimento, Lote, MovimentacaoEstoque, AlertaEstoque, Ocorrencia, AnexoOcorrencia, ProntuarioAutorizado (ver `prisma/schema.prisma`).

Telas: Login, Painel, Cardápio (Mês e Semana), Itens, Estoque, Ocorrências, Calendário, Configurações (+ Usuários), Política de cookies e a avaliação pública `/avaliacao`.

## Fases

0. Projeto base. 1. Regras de negócio (100% cobertura). 2. Banco e seed. 3. Autenticação e sessão. 4. Design system (+ `/dev/ui`). 5. Shell e login. 6. Telas de negócio. 7. Animações. 8. Cookies e LGPD. 9. Endurecimento. 10. Revisão final e README.

Commit por fase: `fase N: descrição curta`.

## Notas de implementação

- Next.js 16 renomeou `middleware.ts` para `proxy.ts`; o projeto usa `src/proxy.ts`.
- Prisma 7 usa driver adapter; em dev, `@prisma/adapter-libsql` sobre arquivo SQLite.

## Regras da v3

Pacote de 17/11/2026 (prompt do usuário), por cima da v2; detalhes e decisões em `PROGRESSO.md` (seção v3). Commit por etapa: `v3 etapa N: descrição`.

- **Dias letivos:** número único de `contarDiasLetivos(anoLetivo, calendario)` em `src/domain/dias-letivos.ts` (segunda a sexta sem FERIADO, NAO_PREVISTO ou RECESSO, mais REPOSICAO em qualquer dia). Nunca gravado no banco. Texto "198 de 200 dias letivos" e "Faltam 2 dias para a meta de 200.". Sábado: "Marcar como letivo de reposição" / "Desfazer reposição"; contador otimista.
- **Quantidade entregue:** `Entrega.quantidadePrincipal` e `quantidadeBebida` (a planejada continua em `quantidade`). "Registrar entrega" no Cardápio (célula de hoje) e no Estoque (card "Entrega de hoje"), mesma Server Action (`registrarEntregaAcao`). Baixa FEFO pelas quantidades reais; correção estorna e baixa de novo, com motivo. Operador: só hoje; admin: também dias anteriores; ninguém: futuro.
- **Removidos:** "Copiar Semana 1 para as demais" e o gráfico de gastos do Painel (substituído pelo card "Resumo do mês", sem gráfico).
- **Avaliação:** deixa de ser anônima. Prontuário obrigatório (formato do IFSP configurável, lista opcional importada por CSV), uma avaliação por prontuário por dia (índice único `prontuarioHash` + `dataEnvio`). Prontuário só como HMAC (`PRONTUARIO_PEPPER`) e AES-256-GCM (`PRONTUARIO_KEY`); admin vê completo, operador mascarado (CJ30•••45), PDF mascarado e só por escolha do admin. Sem cookie `avaliacao_enviada` e sem limite diário por IP; limite de 30 envios por minuto por IP.
- **Erros:** o console deve ficar limpo em todas as rotas (`tests/e2e/console-limpo.spec.ts`). Modal não usa key alternante para reiniciar estado: `useAoAbrir` / `useChaveDeAbertura` (`src/lib/use-ao-abrir.ts`).

## Regras da v2

Resumo de `ALTERACOES_V2.md`. Detalhes e decisões em `PROGRESSO.md`.

- **Visual:** chrome (barra, indicador da aba, dock, botões redondos, login, cards de métrica, modais, banner de cookies) usa `LiquidGlass` (`regular` ou `clear`), com refração por filtro SVG no Chromium e fallback de centro limpo (`blur(6px)`) nos demais. Nunca o borrão de 20px no vidro. Tabelas, formulários e gráficos seguem na superfície forte. Até ~12 vidros com refração por tela.
- **Temas:** Claro, Escuro e Sistema. Cor só por token (`src/styles/tokens.css`, `light-dark()`); nenhuma cor fixa em componente. `Usuario.tema` renderizado no servidor (`<html data-theme>`). Contraste AA nos dois temas (axe no E2E, todas as telas).
- **Animações:** além das exceções acima, o desenho inicial do gráfico de estoque leva 400ms e o elástico do Liquid Glass é uma mola de 250ms (bounce 0.3). Com movimento reduzido: sem brilho móvel, sem elástico, sem "esticar" dos indicadores.
- **Ano letivo:** meta de 200 dias; dia letivo = seg a sex dentro do ano, fora de feriado e recesso, mais sábados de reposição (que entram na R4 da semana deles). O calendário é a fonte da verdade.
- **Cardápio:** visão Mês padrão (Semana 1 a 5, dias do mês vizinho só leitura e valendo na R4); botões "Gerar mês", "Limpar mês" e "Salvar mês" (uma transação só, exige todas as semanas válidas). Com menos de 3 lanches ativos, avisar e não gerar.
- **Estoque:** entrada só por recebimento (lote com validade e custo); baixa FEFO automática ao marcar "Entregue" e estorno ao desmarcar; saldo nunca negativo; movimentações imutáveis; dinheiro em centavos. Projeção de ruptura e aviso de pedido 30 dias antes (`src/domain/stock-projection.ts`).
- **Permissões:** toda Server Action passa por `protegida` (Zod, sessão, Origin, papel quando preciso, auditoria nas mutações). Só admin: usuários, ano letivo, configurações gerais, itens, calendário, estorno de recebimento, ajuste de estoque, ocultar avaliação. Esconder na interface e bloquear no servidor.
- **Avaliação pública:** (substituída na v3 pelo prontuário, ver acima) IP só como hash com sal diário apagado em 30 dias, honeypot, tempo mínimo de 3 s, Origin, comentários sempre como texto.
- **Fotos de ocorrência:** tipo pelo conteúdo, até 5 MB, sem EXIF, fora da pasta pública, servidas só com sessão.
- **Banco:** toda mudança é migração nova e não destrutiva; dados existentes preservados.
- **Testes:** 100% de cobertura em `menu-rules`, `stock-projection`, `ano-letivo`, `cardapio-mes` e `estoque` (e, na v3, `dias-letivos` também está em 100%). Commit por fase: `v2 fase N: descrição`.
