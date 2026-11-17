# Prompt de Alterações v2 — SaaS de Lanche Escolar

Transcrição em Markdown de `prompt-alteração/Prompt de Alterações v2 — SaaS de Lanche Escolar.pdf` (11/11/2026). Em caso de dúvida, o PDF é a fonte.

## Regras para o Claude Code

- Altere, não reescreva. Preserve a arquitetura, as regras R1 a R7, a segurança e os testes do `CLAUDE.md`. Todo teste que já passava continua passando.
- Migrações seguras: toda mudança de banco é uma migração Prisma nova e não destrutiva. Dados existentes são preservados e migrados.
- Validação no servidor: toda nova mutação usa Server Action com Zod, sessão, papel (admin/operador), `Origin` e `Auditoria`.
- Mesma linguagem visual: componentes novos usam `LiquidGlass`, os tokens e `lib/motion.ts`. Todo botão novo tem hover, press, foco e carregamento animados.
- Sem cara de IA: zero emojis, zero frases de efeito, textos curtos em pt-BR.
- Se algo contradizer o `CLAUDE.md`, este prompt vence (registrar em `PROGRESSO.md`).
- Ambiguidade: aplicar a "Decisão padrão" e registrar em `PROGRESSO.md`, sem parar.

## Resumo

| Área          | Mudança                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------- |
| Visual        | Liquid Glass fiel ao iPhone (refração nas bordas, reflexo especular, pouco desfoque); modo claro  |
| Estoque       | Substitui Fornecedores: gráfico em linha, recebimentos, validade, ruptura com aviso 30 dias antes |
| Painel        | Lanche do dia letivo anterior; gráfico de barras trocado por gráfico de gastos                    |
| Cardápio      | Programação do mês inteiro, por Semana 1 a 4 (e 5)                                                |
| Calendário    | Botão para feriado não previsto; contador de 200 dias letivos                                     |
| Itens         | Cadastro de produtos novos em qualquer categoria                                                  |
| Configurações | Usuário atual vira admin e cadastra novos usuários                                                |
| Ocorrências   | Nova aba para casos especiais que também recebe as avaliações dos alunos                          |
| Avaliação     | Rota pública `/avaliacao`, fora do sistema; relatório em PDF                                      |

## Liquid Glass fiel ao iPhone

Alvo: (1) centro limpo, desfoque 2 a 4px; (2) lente nas bordas, fundo deslocado e ampliado, linhas retas entortam; (3) reflexo especular fino, mais forte no canto superior esquerdo e no oposto; (4) luz que acompanha o ponteiro ou a inclinação; (5) cor adaptativa com camada de contraste mínima; (6) material elástico no press e indicadores que deslizam como gota; (7) variantes `regular` e `clear`.

Componente `src/components/ui/LiquidGlass.tsx`. Props: `variant`, `radius`, `as`, `interactive`, `children`. Camadas:

1. Refração (`absolute inset-0`): `backdrop-filter: url(#lg-<id>) blur(2px) saturate(160%)`.
2. Filtro SVG por instância: `feImage` (mapa) → `feDisplacementMap` (`in="SourceGraphic"`, R/G, `scale` 40 a 80) → `feColorMatrix` de saturação. `color-interpolation-filters="sRGB"`.
3. Mapa gerado em `src/lib/liquid-glass/displacement.ts` (canvas): centro neutro (R=G=128), faixa de 12 a 20% do menor lado codifica a normal; perfil squircle convexo, Snell com índice 1.5 (kube.io). Data URL com cache por largura×altura×raio.
4. `ResizeObserver` regera o mapa com debounce de 100ms.
5. Tinta: regular 10% (escuro) / 35% (claro); clear 4% / 15%. Camada de contraste opcional.
6. Especular: borda de 1px por mask + gradiente angular (70% nos cantos sup. esq. e inf. dir., 10% nas laterais) e `inset 0 1px 0 rgba(255,255,255,0.5)`.
7. Brilho móvel: `--lg-x`/`--lg-y` por `pointermove` com rAF; radial-gradient de 10%; gira o ângulo especular.
8. Sombra: `0 8px 24px rgba(0,0,0,0.18)` + `0 1px 2px rgba(0,0,0,0.2)`.
9. Elástico: press `scale(1.04)` com mola (bounce 0.3, ~250ms); indicador ativo com `layoutId` e `scaleX 1.15` no meio do trajeto.

Fallback: refração só em Chromium (detectar e aplicar `lg-refraction`). Safari/Firefox: `blur(6px) saturate(180%)`, especular, brilho e elástico; nunca o borrão de 20px. `prefers-reduced-transparency`/`prefers-contrast: more`: fundo sólido com borda. `prefers-reduced-motion`: sem brilho móvel e sem elástico. Até ~12 instâncias com refração por tela; tabelas, formulários e gráficos usam a superfície forte. `contain: paint`, não animar o filtro.

| Elemento                                    | Variante         | Refração          |
| ------------------------------------------- | ---------------- | ----------------- |
| Barra superior em pílula                    | regular          | Sim               |
| Indicador da aba ativa                      | clear            | Sim, com elástico |
| Dock lateral (e barra inferior no celular)  | regular          | Sim               |
| Botões redondos (busca, notificações, tema) | clear            | Sim               |
| Card de login                               | regular          | Sim               |
| Cards de métrica do painel                  | regular          | Sim               |
| Modais e banner de cookies                  | regular          | Sim               |
| Tabelas, planejador, gráficos, formulários  | superfície forte | Não               |

Página `/dev/ui` com fundo listrado e foto: vidro antigo, LiquidGlass com refração e fallback lado a lado.

## Modo claro

- Claro, Escuro e Sistema (padrão). Botão redondo sol/lua na barra superior; escolha completa em Configurações.
- Preferência em `Usuario.tema`, lida no servidor para `<html data-theme>` sem piscar. Em `/avaliacao`, só `prefers-color-scheme`.
- Tokens em `:root[data-theme="dark"]` e `:root[data-theme="light"]`. Nenhuma cor fixa nos componentes.
- Claro: texto `#111216`, secundário `rgba(17,18,22,0.6)`, tinta regular 35%, borda `rgba(255,255,255,0.6)` + `rgba(0,0,0,0.06)` externa, superfície forte `rgba(255,255,255,0.82)`, sombra suave. Destaque `#2F7BF6`; erro e sucesso ajustados para AA.
- Fundo: mesma foto com sobreposição branca de 25 a 35%.
- Troca animada de 200ms via View Transitions; sem animação com movimento reduzido. Contraste AA nos dois temas.

## Ano letivo de 200 dias

- Admin define início, fim, recessos e meta (padrão 200).
- Dia letivo = seg a sex dentro do ano letivo, não feriado nem recesso. O calendário é a fonte da verdade.
- Contador "143 de 200 dias letivos cumpridos · 57 restantes" no Painel e no Calendário, e o total planejado.
- Abaixo da meta: "O ano letivo está com 199 dias planejados. Faltam 1 para a meta de 200." e permitir reposição.
- Decisão padrão: admin marca um sábado como letivo de reposição e escolhe o tipo (lanche ou biscoito). Sábado com lanche entra na R4 da semana.
- Cálculos com um ano de dados: agregação no banco e índices por data.

## Aba Estoque (substitui Fornecedores)

- `/estoque`, ícone `Boxes`. Fornecedores preservados: lista em painel lateral (botão "Fornecedores") e seleção no recebimento. Rota antiga redireciona para `/estoque` (301).
- Layout: cabeçalho ("Registrar recebimento" primário, "Fornecedores" secundário); faixa de alertas; gráfico em linha com filtros; tabela de saldo; abas internas "Lotes e validade" e "Movimentações".
- Entrada só por recebimento (cada linha cria um lote com quantidade, validade e custo).
- Saída automática ao marcar entrega "Entregue": item principal e bebida, quantidade padrão `Configuracao.alunosAtendidosPorDia`, ajustável na entrega.
- FEFO; lotes vencidos nunca usados. Desmarcar estorna nos mesmos lotes.
- Saldo nunca negativo: bloquear com "Estoque insuficiente de Suco de laranja: 120 disponíveis, 300 necessários." e atalhos "Registrar recebimento" / "Ajustar estoque" (ajuste só admin, motivo obrigatório).
- Descarte por lote (vencido, avariado, outro); "Descartar vencido" rápido.
- `MovimentacaoEstoque` imutável; saldo = soma.

Recebimento (modal): data (padrão hoje, não futura), fornecedor (opcional, + novo), documento (até 60), linhas (≥1): produto (ativos, por categoria), quantidade (>0), validade (obrigatória; aviso se vencida ou < 7 dias), lote (opcional), custo unitário (≥0, último custo do item), observação. Rodapé com total em R$. Toast "Recebimento registrado: 500 Suco de laranja". Estorno só admin (movimentação inversa).

Validade: Vencido, Vence em até 7 dias, Vence em até 30 dias, OK (prazos configuráveis). Avisos no Estoque, no sino e no Painel ("3 lotes vencem nos próximos 7 dias. Suco de uva (lote 2231) vence em 14/11 com 180 unidades."). Risco de perda: "80 unidades de Polvilho devem vencer antes do uso. Considere antecipar no cardápio."

Projeção de ruptura (`src/domain/stock-projection.ts`, pura):

1. Consumo médio: saídas nos últimos 40 dias letivos ÷ dias letivos da janela. Com menos de 10 dias de histórico, usar cardápio planejado e `alunosAtendidosPorDia` e marcar "projeção estimada".
2. Simulação dia a dia pelos próximos dias letivos: com cardápio, quantidade planejada (zero se o item não estiver); sem cardápio, consumo médio. Descontar lotes que vencem antes do uso.
3. Ruptura: primeiro dia com saldo abaixo do necessário.
4. Data limite do pedido: ruptura − 30 dias corridos (configurável).
5. Aviso quando hoje ≥ data limite: "Solicitar reposição de Suco de laranja. Estoque previsto até 12/12 (30 dias). Sugestão de pedido: 1.400 unidades." (60 dias letivos de consumo − saldo, configurável).
6. "Marcar como solicitado": some até o próximo recebimento ou até faltar 7 dias para a ruptura (reaparece em vermelho).
7. Testes: sem histórico, feriado no meio, item fora do cardápio, lote vencendo antes do uso, recebimento que empurra a ruptura, ano letivo terminando antes da ruptura (não avisar).

Gráfico em linha: X datas, Y unidades; uma linha por produto ou por categoria. Projeção tracejada até a ruptura (ponto), linha vertical na data limite e em "Hoje". Filtros em pílula: Por produto/Por categoria; produtos (padrão os 5 de menor cobertura) ou categorias; período 30 dias, 90 dias, Ano letivo, personalizado; na URL (`?modo=produto&itens=...&de=...&ate=...`). Tooltip com data, quantidades e "Recebimento de 500" (triângulos no eixo X). SVG próprio com Motion (desenho 400ms; troca anima a forma). Série diária agregada no servidor.

Tabela: Produto, Categoria, Saldo, Consumo médio/dia letivo, Cobertura, Ruptura prevista, Próxima validade, Estado; ordenada por menor cobertura; linha abre o detalhe do item.

## Painel

- Card "Última entrega": último dia letivo antes de hoje (segunda mostra sexta), com status e quantidade; sem registro: "Sem registro de entrega em 07/11" + "Registrar".
- Cards: Entrega de hoje, Última entrega, Dias letivos (143 de 200), Alertas de estoque.
- Gráfico de gastos: barras empilhadas por mês do ano letivo, por categoria, em R$. Consumo (custo dos lotes baixados) ou Compras (recebimentos). Ao lado: gasto do mês, variação vs. mês anterior, custo médio por aluno por dia letivo. Tooltip por categoria e total. Mês atual com projeção tracejada pelo cardápio.
- "Próximas entregas" continua; card de alertas com link para `/estoque`.

## Cardápio mensal

- Visão padrão "Mês" além de "Semana"; setas e "Mês atual".
- Linhas Semana 1 a 4 (e 5), colunas seg a sex, rótulo "Semana 2 · 10/11 a 14/11".
- Semana 1 = primeira semana (seg a dom) com dia letivo do mês. Dias do mês vizinho esmaecidos e somente leitura, mas contam para a R4.
- Não letivos marcados e bloqueados.
- "Gerar mês", "Limpar mês" (só não entregues, com confirmação), "Salvar mês". (v3, 17/11/2026: o botão de copiar a Semana 1 para as demais foi removido.)
- `validarSemana` por semana; "Semana 3 · 1 problema". "Salvar mês" em transação única, só se tudo válido.
- Impacto no estoque: "Este mês consome 6.300 sucos. Suco de laranja não é suficiente a partir da Semana 3."
- Dias "Entregue" não mudam pela visão mensal.

## Calendário

- "Cadastrar feriado não previsto": data (só dias letivos), motivo (Feriado municipal, Ponto facultativo, Suspensão de aulas, Outro), observação.
- Entrega planejada no dia: "Existe uma entrega planejada para 20/11 (Empadinha + Suco de uva). Ela será cancelada." Entregue: bloquear e explicar.
- Após salvar: tipo `NAO_PREVISTO`, contador recalculado (aviso abaixo da meta), projeção recalculada, auditoria.
- Cores e legenda para feriado previsto, não previsto, recesso e reposição.

## Itens

- "Novo item": nome, categoria, unidade (unidade, caixa, pacote, litro), custo de referência, e "Pode acompanhar lanche" (só bebida).
- Editar e desativar (nunca apagar item com entrega ou estoque).
- R5 pelo campo `compativelComLanche`.
- R4 exige ao menos 3 lanches ativos: "São necessários ao menos 3 lanches ativos para montar uma semana completa." Gerador não entra em loop.
- Testes do domínio com itens dinâmicos (bebida nova incompatível, quinto lanche).

## Configurações: admin e usuários

- Migração define `luiscae@ifsp.edu.br` como ADMIN.
- Seção "Usuários" (só admin): nome, e-mail, papel, último acesso, ativo; "Novo usuário".
- Cadastro com senha temporária de 12 caracteres exibida uma vez (copiar); `deveTrocarSenha = true`.
- Desativar (encerra sessões), reativar, trocar papel, nova senha temporária. Admin não se desativa nem remove o próprio papel se for o único admin.
- Operador: entregas, recebimentos, ocorrências e cardápio; sem Usuários, ano letivo, estorno de recebimento ou ajuste de estoque. Esconder e bloquear no servidor.
- Novas configurações (admin): ano letivo e meta, alunos por dia, prazos de validade, antecedência do pedido, janela da média, cobertura da sugestão, link/QR da avaliação.

## Ocorrências (`/ocorrencias`, ícone `MessageSquareWarning`)

- "Registrar ocorrência": data, entrega (pela data), item afetado, tipo (Qualidade do produto, Quantidade, Atraso, Reação alérgica, Embalagem, Outro), gravidade (Baixa, Média, Alta), descrição (até 1.000), lote (sugerido) e quantidade afetada.
- Até 3 fotos (JPEG/PNG/WebP, 5 MB): tipo pelo conteúdo, sem EXIF, miniatura, fora da pasta pública, só para logados.
- Perda: "Descartar 12 unidades do lote 1182" ligado à ocorrência.
- Status Aberta, Em análise, Resolvida ("O que foi feito").
- Lista unificada equipe + alunos; filtros origem, período, item, tipo, gravidade, nota, status. 4 números no topo.
- Admin oculta avaliação com motivo (fora das médias e do PDF, fica na auditoria).

## Rota pública `/avaliacao`

- `src/app/(publico)/avaliacao/`, sem chrome, sem links internos. Proxy libera só ela.
- Celular, QR code (PNG em Configurações). Card Liquid Glass: "Avalie o lanche" + data; lanche de hoje ou do último dia letivo ("Pão com carne e Suco de laranja · quarta, 11/11"); sem entrega nos últimos 3 dias letivos: "Nenhum lanche para avaliar agora."; nota 1 a 5 com estrelas ("Ruim" a "Ótimo"); chips Sabor, Temperatura, Quantidade, Aparência, Bebida; comentário até 500 com contador; turma opcional; "Enviar avaliação" → "Avaliação enviada. Obrigado." com check desenhado.
- LGPD: anônima; IP só como hash com sal diário, apagado após 30 dias. "Sua avaliação é anônima."
- Anti-abuso: 3 envios por hash/dia, honeypot, mínimo 3 s, Origin, CSP, cookie necessário `avaliacao_enviada` até o fim do dia. Comentários sempre escapados.
- Cria `Ocorrencia` com `origem = ALUNO`.

## Relatório em PDF

- "Gerar relatório PDF" com os filtros atuais; modal com "Incluir comentários" e "Incluir ocorrências da equipe".
- `GET /api/relatorios/avaliacoes?de=...&ate=...` autenticado, `@react-pdf/renderer`. Nome `relatorio-avaliacoes-2026-11-01_a_2026-11-30.pdf`.
- A4, Inter, preto e cinza, azul só nos gráficos: capa, resumo (total, média, distribuição 1 a 5, ocorrências por tipo e gravidade), média por item, pontos mais citados, ocorrências da equipe, comentários por item e data, rodapé com página.
- Menos de 2 MB por mês; fotos só com "Incluir fotos". Auditoria em cada geração.

## Banco

Uma migração por fase, não destrutivas. Dinheiro em centavos.

- `Usuario`: + `tema` (CLARO/ESCURO/SISTEMA), `ativo`, `ultimoAcessoEm`. `luiscae@ifsp.edu.br` → ADMIN.
- `Item`: + `unidade`, `custoReferenciaCentavos`.
- `Fornecedor`: mantida (+ `ativo`).
- `Recebimento` (id, data, fornecedorId?, documento?, observacao?, criadoPor, estornado, criadoEm; índice data).
- `Lote` (id, itemId, recebimentoId, codigoLote?, validade, quantidadeRecebida, custoUnitarioCentavos; índice itemId+validade).
- `MovimentacaoEstoque` (id, loteId, itemId, tipo ENTRADA/SAIDA_ENTREGA/ESTORNO/AJUSTE/DESCARTE, quantidade com sinal, data, entregaId?, ocorrenciaId?, motivo?, usuarioId; só inserção; índices itemId+data e loteId).
- `AlertaEstoque` (id, itemId, tipo REPOSICAO/VALIDADE/VENCIDO, dataRuptura?, dataLimitePedido?, quantidadeSugerida?, solicitadoEm?, solicitadoPor?, resolvidoEm?; um aberto por item+tipo).
- `Entrega`: + `quantidade`.
- `DiaLetivo`: + `tipo` (LETIVO/FERIADO/NAO_PREVISTO/RECESSO/REPOSICAO), `motivo`, `tipoEntregaReposicao?`.
- `AnoLetivo` (id, ano, inicio, fim, metaDias 200, ativo; um ativo).
- `Ocorrencia` (id, origem EQUIPE/ALUNO, data, entregaId?, itemId?, loteId?, tipo?, gravidade?, nota?, aspectos?, texto, turma?, status, solucao?, oculta, motivoOcultacao?, criadoPor?, ipHash?, criadoEm; índices data, origem, itemId).
- `AnexoOcorrencia` (id, ocorrenciaId, caminho, mime, tamanho, miniatura; máx. 3).
- `Configuracao`: nomeEscola, alunosAtendidosPorDia, diasAvisoValidade (30), diasAvisoCritico (7), antecedenciaPedidoDias (30), janelaMediaDiasLetivos (40), coberturaSugestaoDiasLetivos (60), turmas, permitirRepetirBiscoito, permitirRepetirBebida.

Seed: custos dos 16 itens, ano letivo de 200 dias, dois recebimentos (lote vencendo em 5 e em 20 dias), um mês de entregas entregues, 3 ocorrências da equipe e 25 avaliações. Senhas só do `.env`.

## Plano de execução

Cada fase: lint, typecheck, unitários e E2E passando; commit `v2 fase N: descrição`; `PROGRESSO.md` atualizado.

0. Diagnóstico (mapa em `PROGRESSO.md`, estado inicial dos testes, sem alterar código).
1. Banco (migrações, seed, ADMIN).
2. Domínio (itens dinâmicos, `gerarMes`, reposição, `stock-projection.ts`, contagem de dias letivos; 100% de cobertura).
3. Liquid Glass e modo claro (`/dev/ui`, troca de todos os vidros, AA nos dois temas).
4. Usuários e permissões (E2E: operador não acessa Usuários nem por URL nem por action).
5. Itens, Calendário e ano letivo.
6. Estoque.
7. Cardápio mensal e Painel.
8. Ocorrências, `/avaliacao` e PDF.
9. Revisão final (checklist, README, CLAUDE.md).

## Checklist de aceite

Visual: LiquidGlass no chrome com refração (Chrome), especular e brilho; indicador elástico; claro/escuro/sistema sem piscar, AA; fallback Safari/Firefox e transparência reduzida.
Estoque: Fornecedores substituída sem perda; recebimento com vários produtos; FEFO, estorno, saldo nunca negativo; avisos de validade no Estoque, barra e Painel; aviso de reposição 30 dias antes; gráfico em linha com projeção e filtros.
Demais abas: Painel com última entrega e gastos; cardápio mensal com R4 entre meses; feriado não previsto, contador e reposição; novos itens e R5 por campo; admin e operador.
Ocorrências: fotos e descarte por lote; `/avaliacao` anônima com anti-abuso; avaliações na aba com filtro de origem; PDF abaixo de 2 MB.
Qualidade: testes passando, gitleaks limpo, `npm audit` sem alta; toda mutação com Zod, sessão, papel, Origin e auditoria; Painel, Estoque e Cardápio abaixo de 1,5 s com um ano de dados.
