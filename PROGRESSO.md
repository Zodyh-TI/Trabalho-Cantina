# Progresso

## Auditoria por simulação (27/11/2026)

Pedido do usuário: simular muitos usuários ao mesmo tempo, procurar erros, conferir a proteção das chaves e comparar com sistemas parecidos. Scripts em `tests/simulacao/` (ver o README de lá); relatório completo em `RELATORIO_SIMULACAO.md`.

- IP dos limites de tentativa vem da entrada do `X-Forwarded-For` acrescentada pelo proxy (`PROXIES_CONFIAVEIS`, padrão 1), nunca da primeira (que o cliente forja). Novo limite: 10 falhas na mesma conta em 15 min, de qualquer IP.
- Corrida: trava otimista (`atualizadoEm`) ao registrar entrega e ao mudar status; descarte e ajuste de estoque leem o saldo dentro da transação; cadastro duplicado simultâneo (usuário, item, fornecedor) devolve a mensagem de duplicidade em vez de erro interno.
- Celular: `overflow-wrap: break-word` no corpo (comentário de aluno com palavra gigante alargava Ocorrências para 3.937 px) e `Segmented` com rolagem lateral (Estoque ficava com 510 px e o dock saía da tela).
- Console limpo: cancelamento de View Transition por mudança de tamanho de tela (mensagem nova do Chromium que o React não reconhece) deixa de virar exceção global (`src/lib/transicao-abortada.ts`).

## v3 — Terceiro pacote de mudanças (17/11/2026)

Prompt do usuário de 17/11/2026 (todas as etapas concluídas), por cima de `CLAUDE.md` e `ALTERACOES_V2.md`; onde houver conflito, ele vence. Commit por etapa: `v3 etapa N: descrição`.

| Etapa | Descrição                                 | Estado    |
| ----- | ----------------------------------------- | --------- |
| 1     | Chave duplicada no calendário             | concluída |
| 2     | Varredura geral de erros                  | pendente  |
| 3     | Contagem automática de dias letivos       | pendente  |
| 4     | Quantidade realmente entregue             | pendente  |
| 5     | Remover "Copiar Semana 1 para as demais"  | pendente  |
| 6     | Remover gráfico de gastos (Resumo do mês) | pendente  |
| 7     | Avaliação com prontuário                  | pendente  |
| 8     | Revisão final                             | pendente  |

### Depois da v3 (17/11/2026)

- Pedido do usuário: "deixe o programa como se eu tivesse aberto hoje". Escolha confirmada: apagar tudo, inclusive o catálogo de itens. Novo script `npm run db:zerar -- --confirmar` (`prisma/zerar.ts`): faz backup do SQLite em `prisma/backups/` (ignorado pelo git), recusa rodar em produção e sem `--confirmar`, e apaga itens, entregas, estoque (recebimentos, lotes, movimentações, alertas), fornecedores, compras, ocorrências e avaliações (com as fotos), lista de prontuários, ano letivo, calendário e configurações (voltam ao padrão). Mantém usuários e sessões, a auditoria (somente inserção, protegida por trigger) e os feriados nacionais. Rodado no `prisma/dev.db`. O seed continua criando os dados de exemplo para os testes (`npm run db:seed` os traria de volta).
- Fundo novo, a pedido do usuário ("um fundo melhor, talvez com animação"): a foto do refeitório deu lugar a quatro campos de luz suaves que derivam devagar (azul de destaque, azul profundo, areia e verde-água, saturação baixa), com granulação fina. Decisões: só `transform` anima, com degradês radiais já suaves (sem `filter: blur`), em ciclos longos e desencontrados (45 a 67 s, ida e volta); é a única animação contínua da interface, exceção registrada aqui; com `prefers-reduced-motion` fica parado; cores por token nos dois temas. Sem roxo nem rosa (regra anti "cara de IA"). Conferido: contraste AA com axe nos temas claro e escuro, testes de movimento reduzido e de vidro (15 testes) e console limpo com o banco zerado (catálogo vazio, sem ano letivo).

### Etapa 8 — revisão final

- Seed: um sábado de reposição (biscoito, duas semanas atrás, entregue); uma entrega em cada cinco com quantidade real diferente da planejada (285 lanches e 290 bebidas de 300), com a baixa pelas quantidades reais; 25 avaliações com prontuários fictícios CJ30xxxxx (só hash e cifra); Suco de uva com ruptura determinística na semana seguinte.
- README e CLAUDE.md atualizados: quantidade entregue, contagem de dias letivos, prontuário, Resumo do mês e remoções. CLAUDE.md ganhou a seção "Regras da v3".
- `prisma/dev.db` local: as migrações novas (não destrutivas) foram aplicadas com `prisma migrate deploy`, com backup antes; o seed não foi rodado de novo no banco de desenvolvimento.

Checklist (17/11/2026):

- [x] Sem erro de key no calendário: teste de componente `calendario-modais.test.tsx` (falha no código antigo, passa no novo).
- [x] Console limpo em todas as rotas: `console-limpo.spec.ts` passou nos 4 cenários (claro/escuro, 375/1440px) nas rodadas das etapas 2 a 6.
- [x] Sábado de reposição sobe o contador de 197 para 198 na hora: domínio (`dias-letivos.test.ts`), serviço (`calendario.test.ts`) e E2E do calendário (marcar e desfazer sem recarregar).
- [x] Quantidade entregue registrável pelo Cardápio e pelo Estoque, com baixa pelas quantidades reais: `entrega-service.test.ts` e `v3-entrega.spec.ts`.
- [x] "Copiar Semana 1 para as demais" removido por completo (botão, função, testes, documentação; sem import morto).
- [x] Gráfico de gastos removido e substituído pelo "Resumo do mês": `resumo-mes.test.ts` e E2E do Painel.
- [x] `/avaliacao` exige prontuário e aceita uma avaliação por prontuário por dia: `avaliacao.test.ts`, `v2-ocorrencias.spec.ts` e `v3-avaliacao.spec.ts`.
- [x] Prontuário protegido por hash e cifra e mascarado para o operador; nenhum prontuário em texto puro no banco (teste dedicado e conferência no seed).
- [x] Lint (`--max-warnings=0`), typecheck, build (sem avisos) e 267 testes unitários com cobertura passando; `dias-letivos`, `menu-rules`, `stock-projection`, `ano-letivo`, `cardapio-mes` e `estoque` em 100%.
- [~] E2E: a rodada completa depois da etapa 6 passou (40 de 43 e as 3 restantes corrigidas e repetidas). Os testes das etapas 7 e 8 passaram em rodadas parciais (`v2-ocorrencias`, `v3-avaliacao`, `v3-entrega`, calendário, estoque, painel). A rodada completa final foi interrompida pelo sistema por falta de memória: as 17 falhas registradas são todas quedas do navegador ou do worker (`Target crashed`, `worker process exited unexpectedly`), nenhuma de asserção. Falta repetir a rodada completa com memória livre.
- [~] gitleaks: não está instalado nesta máquina (o pre-commit avisa e segue; roda no CI). Busca manual nos commits da v3: nenhum segredo; `.env` e bancos não versionados; valores de teste e CI são fictícios de baixa entropia.

### Etapa 7 — avaliação com prontuário, uma por aluno por dia

Este prompt substitui a regra da v2 de avaliação anônima (registrado aqui, como pedido).

- `/avaliacao` pede "Prontuário" (obrigatório, acima da nota), com `inputmode="text"`, `autocomplete="off"`, maiúsculas automáticas e sem correção. Normaliza para maiúsculas e remove espaços e hífens. Formato padrão do IFSP `^[A-Z]{2}[0-9]{7}$` (2 letras do campus + 7 dígitos, ex.: CJ3012345), configurável em Configurações. Inválido: "Prontuário inválido. Use o formato CJ3012345." (no cliente e no servidor, com a mesma expressão).
- Lista de prontuários: em Configurações (só admin), importação de CSV de uma coluna (cabeçalho, aspas, BOM e repetidos tratados; até 512 KB; substitui a anterior) e "Remover lista". Com lista, só prontuários dela avaliam ("Prontuário não encontrado na lista da escola."); sem lista, qualquer prontuário válido. A lista guarda só o HMAC de cada prontuário (`ProntuarioAutorizado.hash`), nunca o texto.
- Unicidade: uma avaliação por prontuário por dia civil em America/Sao_Paulo, garantida no banco por índice único em `(prontuarioHash, dataEnvio)`. Violação (inclusive envio simultâneo, erro P2002): "Este prontuário já enviou uma avaliação hoje." Decisão: o índice usa `dataEnvio` (dia do envio) e não `Ocorrencia.data` (dia do lanche avaliado). Sem entrega nova, o lanche avaliado amanhã continua sendo o de hoje, e com `data` o aluno ficaria bloqueado no dia seguinte, o que contraria a regra.
- Removidos o cookie `avaliacao_enviada` e o limite de 3 envios por IP por dia (todos os alunos usam o mesmo Wi-Fi). Ficam: limite contra rajadas de 30 envios por minuto por hash de IP, honeypot, tempo mínimo de 3 s com token assinado e checagem de Origin.
- Privacidade (LGPD): `prontuarioHash` = HMAC-SHA256 com `PRONTUARIO_PEPPER` (só para a unicidade); `prontuarioCifrado` = AES-256-GCM com `PRONTUARIO_KEY` (IV aleatório, `v1.<iv>.<tag>.<cifra>`), para a coordenação identificar o aluno. O prontuário nunca é gravado em texto puro nem em log (a action registra só o nome do erro; a auditoria não recebe o prontuário). `src/lib/env.ts` valida as duas variáveis (pepper com 32+ caracteres, chave de 32 bytes em base64) e as exige em produção; `.env.example` documenta com valores fictícios; testes e CI usam valores fictícios de baixa entropia. Decisão: em desenvolvimento, a ausência só falha ao usar o prontuário, para não derrubar o resto do app. No `.env` local foram gerados valores aleatórios.
- Exibição em Ocorrências: admin vê o prontuário completo; operador vê mascarado (CJ30•••45). PDF: por padrão sem prontuário; o admin pode marcar "Incluir prontuários", e o PDF sai com eles mascarados. A rota do PDF ignora o pedido vindo de quem não é admin.
- Retenção: `prontuarioCifrado` é apagado das avaliações com mais de 1 ano letivo (decisão: 365 dias) a cada login de admin; os hashes de prontuário e de IP são apagados depois de 30 dias, a cada envio.
- Migração `20261117130000_v3_prontuario` (não destrutiva): colunas novas em `Ocorrencia` e `Configuracao.padraoProntuario`, tabela `ProntuarioAutorizado`, índice único. As avaliações antigas, anônimas, ficam com prontuário nulo e continuam válidas.
- Textos: "Sua avaliação é anônima." virou "Seu prontuário é usado para permitir uma avaliação por dia e pode ser consultado pela coordenação." A página `/cookies` (política de cookies e privacidade) ganhou a seção "Avaliação do lanche pelos alunos" (sem cookie, hash e cifra, máscara, retenção). Decisão: a versão da política de cookies não mudou, porque nenhum cookie novo foi criado (o `avaliacao_enviada` não constava da tabela); mudar a versão reabriria o banner de todos sem motivo.
- Seed: as 25 avaliações de exemplo têm prontuários fictícios CJ30xxxxx, gravados só como hash e cifra.
- Testes: `tests/unit/prontuario.test.ts` (formato, normalização, máscara, CSV, HMAC, AES-GCM, adulteração, segredos), `tests/unit/avaliacao.test.ts` (o mesmo prontuário duas vezes no mesmo dia é bloqueado, inclusive às 23h50 de São Paulo; no dia seguinte é aceito; o índice único barra o segundo envio direto no banco; dois prontuários no mesmo IP são aceitos; formato inválido recusado; fora da lista recusado; rajada de 30 por minuto; retenção; admin vê completo e operador mascarado; nenhum prontuário em texto puro no banco), `tests/unit/env.test.ts` e E2E `v2-ocorrencias` (atualizado) e `v3-avaliacao`.

### Etapa 6 — gráfico de gastos substituído pelo "Resumo do mês"

- Removidos do Painel: o gráfico de barras (`painel/GraficoGastos.tsx`), as agregações `gastosPorMes` e `resumoGastos`, o modo Compras (controle segmentado Consumo/Compras e o parâmetro `?gastos=`) e a projeção tracejada do mês. Também saiu código morto que só servia a gráficos antigos do Painel: `LineChart.tsx`, `GraficoPainel` (em `Visao.tsx`) e as séries `graficoSemana`/`graficoMes` de `dadosPainel`. O gráfico em linha do Estoque (`GraficoEstoque`) continua igual.
- Novo card "Resumo do mês" (`painel/ResumoMes.tsx`, sem gráfico), em linhas de texto com números tabulares e a contagem animada (`NumeroAnimado`, agora com formatos inteiro, reais e com sinal):
  - gasto do mês até hoje (R$);
  - gasto por categoria (Lanche, Bebida, Biscoito), com valor e percentual;
  - custo médio por aluno por dia letivo (gasto ÷ soma das quantidades realmente entregues);
  - entregas realizadas e planejadas no mês ("14 de 21 entregas");
  - entregue menos planejado no mês, em unidades.
- Variação discreta abaixo de cada número ("+4,2% sobre outubro", "−3 sobre outubro", "sem base em outubro"). Decisão: o mês atual vai do dia 1 até hoje e é comparado ao mesmo período do mês anterior (dia 1 até o mesmo dia), para não comparar meio mês com um mês inteiro.
- Gasto = custo dos lotes baixados nas entregas, líquido de estornos (o antigo modo Consumo). Domínio puro em `src/domain/resumo-mes.ts`, somas no banco em `resumoDoMes` (`painel-consultas.ts`).
- O card "Última entrega" mostra a quantidade realmente entregue quando a entrega foi feita.
- Testes: `tests/unit/resumo-mes.test.ts` e E2E do Painel atualizado (resumo presente, sem barras nem o controle Compras).

### Etapa 5 — remover "Copiar Semana 1 para as demais"

- Removidos o botão da visão Mês (`MonthPlanner`, com o ícone `Copy`), a função de domínio `copiarSemana1` (`src/domain/cardapio-mes.ts`, e o import `diaDaSemana` que só ela usava) e os dois testes que existiam só para ela.
- Não havia Server Action própria: a cópia era feita no cliente e gravada pelo "Salvar mês", que continua.
- Documentação: a menção em `ALTERACOES_V2.md` foi trocada por uma nota da remoção; `README.md` e `CLAUDE.md` não citavam o botão.
- Botões da visão Mês: "Gerar mês", "Limpar mês" e "Salvar mês". Lint sem import morto, typecheck e build sem rota quebrada; cobertura de `cardapio-mes.ts` continua 100%.

### Etapa 4 — quantidade realmente entregue

- Banco: migração `20261117120000_v3_quantidade_entregue` (não destrutiva) adiciona `Entrega.quantidadePrincipal` e `Entrega.quantidadeBebida`. As entregas já feitas recebem a quantidade existente (`quantidade` ou, sem ela, `alunosAtendidosPorDia`, que era o valor baixado). `quantidade` continua sendo a planejada.
- Server Action única `registrarEntregaAcao` (`protegida`: Zod, sessão, Origin, auditoria `entrega_registrada` / `entrega_corrigida`), serviço `src/server/entrega-service.ts`. Cardápio e Estoque usam o mesmo componente `RegistrarEntrega` (botão + modal Liquid Glass) e a mesma action, que revalida Cardápio, Estoque, Painel e Calendário.
- Modal: "Lanches entregues" (ou "Biscoitos entregues" quando o item principal é biscoito: terça, quinta e reposição de biscoito) e "Bebidas entregues", inteiros de 0 até o saldo disponível, preenchidos com a planejada; observação opcional; na correção, "Motivo da correção" obrigatório.
- Baixa FEFO com as quantidades informadas, separadas por item (`baixarEntrega` aceita uma quantidade para cada). Correção: estorna as saídas anteriores nos mesmos lotes (motivo "Correção de quantidade: ...") e gera as novas, numa transação.
- Acima do saldo: o campo mostra "Estoque insuficiente de Suco de laranja: 120 disponíveis.", o botão de confirmar fica desabilitado e aparece o atalho "Registrar recebimento". O servidor bloqueia do mesmo jeito, sem baixar nada.
- Diferença no histórico do dia: "Entregues 285 de 300 planejados" na célula do Cardápio (Semana e Mês), no card "Entrega de hoje" do Estoque e na mensagem de sucesso.
- Onde fica o botão: célula de hoje no Cardápio (Semana e Mês), substituindo "Marcar entregue" para o dia atual; card "Entrega de hoje" no topo do Estoque (item principal, bebida, quantidade planejada, estado). Já entregue, o botão vira "Corrigir quantidade".
- Permissões (decisão): operador registra e corrige só o dia de hoje; admin também corrige (e registra) dias anteriores, pelo Cardápio na visão Semana; ninguém registra dia futuro. O atalho "Marcar como entregue" do Painel e "Marcar entregue" dos dias anteriores continuam, gravando a quantidade planejada como entregue.
- Consumo médio da projeção: já era calculado das saídas reais (`MovimentacaoEstoque`), que agora seguem as quantidades informadas.
- Testes: `tests/unit/entrega-service.test.ts` (baixa pelas quantidades reais, correção de 300 para 280 com estorno nos mesmos lotes, bloqueio acima do saldo, zero e inteiros, permissões por papel e data, atalho "Marcar entregue", dados do modal) e `tests/e2e/v3-entrega.spec.ts` (registrar pelo Cardápio e conferir no Estoque; corrigir pelo Estoque e conferir no Cardápio, Semana e Mês; bloqueio acima do saldo).

### Etapa 3 — contagem automática de dias letivos

- Causa: o número grande do contador (Calendário e Painel) era o de dias **cumpridos** (anteriores a hoje). Um sábado de reposição futuro só mudava o total do ano, que aparecia em texto secundário; por isso "197 de 200" não subia.
- `src/domain/dias-letivos.ts`: `contarDiasLetivos(anoLetivo, calendario)` (e `listarDiasLetivos`, `ehDiaLetivo`) é a única fonte do número. Conta dias do ano letivo de segunda a sexta sem FERIADO, NAO_PREVISTO ou RECESSO, mais todo dia marcado como REPOSICAO, em qualquer dia da semana. `ehLetivo` (menu-rules) e `resumoAnoLetivo` (ano-letivo) delegam a ele.
- Nenhum contador é gravado no banco nem em cache: o número é recalculado do calendário a cada leitura (conferido no schema e nas consultas).
- Texto: "198 de 200 dias letivos" e, abaixo da meta, "Faltam 2 dias para a meta de 200." (com 1: "Falta 1 dia para a meta de 200."). Atingida a meta, o aviso some. No Calendário, a linha secundária mostra os dias cumpridos e o período do ano letivo.
- Calendário: o sábado abre um modal com "Marcar como letivo de reposição" (com o tipo de entrega, lanche ou biscoito) e, se já é reposição, "Desfazer reposição". O contador muda na hora com `useOptimistic` (+1, -1; feriado não previsto -1; dia útil letivo/não letivo ±1, só dentro do ano letivo) e com a contagem animada dos cards (`NumeroAnimado` agora conta a partir do valor anterior, então 197 vai para 198 sem recontar do zero). A resposta da action traz o valor do servidor.
- Toda mutação de calendário revalida Calendário, Painel, Cardápio e Estoque (`CAMINHOS_CALENDARIO`). O projeto não usa `revalidateTag`.
- O sábado de reposição já entrava no planejador do Cardápio (coluna Sáb, com o tipo escolhido e o lanche na R4 da semana) e na projeção de estoque (via `ehLetivo`); agora a mesma regra única cobre os dois.
- Testes: `tests/unit/dias-letivos.test.ts` (197 + sábado de reposição = 198; desfazer volta a 197; feriado não previsto numa quarta reduz 1; sábado sem reposição não conta; fora do ano letivo não conta; textos), teste de serviço em `calendario.test.ts` (reposição e desfazer no banco) e E2E do calendário (feriado, reposição e desfazer sem recarregar).

### Etapa 2 — varredura geral de erros

Build (`next build`, Turbopack), lint (ESLint direto, `--max-warnings=0`) e typecheck sem erro nem aviso. Guia do Next 16 conferido (`node_modules/next/dist/docs/01-app/02-guides/upgrading/version-16.md`): o projeto já usava `src/proxy.ts`, `params`/`searchParams`/`cookies()`/`headers()` com `await`, ESLint chamado diretamente e nenhuma API removida (`revalidateTag` de um argumento, `next/legacy/image`, `images.domains`, runtime config). Nada a migrar.

| Erro                                                                          | Causa                                                                                                                                                                                                                                    | Correção                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Key duplicada `fechado` no calendário                                         | Ver etapa 1                                                                                                                                                                                                                              | Etapa 1                                                                                                                                                                                                    |
| E2E `v2-calendario-itens` falhava (199 esperado, 200 recebido)                | O teste usava a semana 3 semanas à frente; com o ano letivo do seed terminando em 04/12, a semana caía fora do ano e o feriado não mudava o contador                                                                                     | O teste lê o fim do ano letivo na tela e escolhe uma semana dentro dele (pula com motivo se não houver)                                                                                                    |
| E2E `v2-estoque` falhava só na suíte completa                                 | O único aviso de reposição do seed era uma ruptura no último dia letivo; testes anteriores mudam o cardápio da semana e o aviso sumia                                                                                                    | Seed: Suco de uva cobre só até o fim da semana atual mais um dia; a ruptura cai na semana seguinte, qualquer que seja a data                                                                               |
| E2E `v2-estoque` ainda dependente da ordem (rodada completa das etapas 2 a 6) | O teste do calendário salva o cardápio da semana seguinte; sem Suco de uva nela, o aviso sumia. Com a ruptura a 7 dias ou menos o aviso é crítico e continua depois de "solicitado" (regra da v2), e o teste esperava que sumisse        | Seed: a semana seguinte começa com Suco de uva e o estoque dele cobre só esta semana (+100); o teste confere a regra certa conforme os dias até a ruptura (some acima de 7 dias; continua, crítico, até 7) |
| E2E do calendário: "Semana salva." duplicado                                  | Durante a transição de 2 s entre páginas há duas cópias do texto no DOM                                                                                                                                                                  | Seletor restrito ao elemento visível                                                                                                                                                                       |
| E2E `cookies` com `net::ERR_NETWORK_IO_SUSPENDED`                             | Rede do sistema suspensa durante o `page.reload()` (ambiente, não o app)                                                                                                                                                                 | Repetido: passa                                                                                                                                                                                            |
| Prévia do feriado não previsto sem tratamento de erro                         | `previaDiaAcao(...).then(...)` sem `catch` e sem tratar `{ ok: false }`: a prévia ficava nula e o botão "Cadastrar" desabilitado para sempre, sem mensagem                                                                               | `.catch` e mensagem "Não foi possível consultar o dia. Tente de novo."                                                                                                                                     |
| Prévia da ocorrência sem `catch`                                              | Promise rejeitada sem tratamento                                                                                                                                                                                                         | `.catch` (a prévia só sugere entrega e lote)                                                                                                                                                               |
| Telas desatualizadas após mutação                                             | `alterarStatus` (baixa e estorno de estoque) não revalidava `/estoque` nem `/calendario`; `definirDia` (feriado previsto) não revalidava `/estoque`; itens não revalidavam `/estoque`; ocorrência com descarte não revalidava `/estoque` | Grupos `CAMINHOS_ENTREGA` e `CAMINHOS_CALENDARIO` (`/cardapio`, `/painel`, `/calendario`, `/estoque`) em todas as mutações de entrega, cardápio e calendário                                               |
| Data de "marcado como solicitado" em UTC                                      | `solicitadoEm.toISOString().slice(0, 10)` dá o dia seguinte entre 21h e 0h em São Paulo                                                                                                                                                  | `hojeNaEscola(solicitadoEm)` (dia civil em America/Sao_Paulo)                                                                                                                                              |

Conferências sem erro encontrado:

- Keys: todas as listas têm key; as repetíveis foram revistas (marcas do eixo Y são únicas pela escala; violações do cardápio semanal usam código + campo + mensagem).
- Datas e fuso: "hoje" vem sempre de `hojeNaEscola()` (America/Sao_Paulo) no servidor; nenhum componente de cliente calcula a data atual na renderização; `Intl.DateTimeFormat` de data e hora sempre com `timeZone: "America/Sao_Paulo"`; números formatados com `Intl.NumberFormat("pt-BR")` dão o mesmo texto no Node e no Chromium.
- Server Actions: todas passam por `protegida` (try/catch com erro genérico) ou têm try/catch próprio (avaliação pública).
- Projeção de estoque com o seed: para cada item controlado, saldo da tabela = soma dos lotes = ponto de hoje no gráfico = início da linha tracejada; ruptura da tabela = ruptura do gráfico; o alerta de reposição usa a mesma ruptura.
- Teste permanente `tests/e2e/console-limpo.spec.ts`: entra como admin e visita painel, cardápio (Semana e Mês), estoque, itens, calendário, ocorrências, configurações, `/avaliacao`, `/cookies` e `/login`, nos temas claro e escuro e em 375px e 1440px, abrindo os modais principais. Falha em `console.error`, `console.warn`, exceção não tratada e resposta 4xx/5xx. Os 4 cenários passaram.
- Rodada E2E completa depois da etapa 6: 40 de 43 passaram; as 3 falhas estão na tabela acima, corrigidas e repetidas (passando).

### Etapa 1 — chave duplicada no calendário

- Causa: `CalendarioMes` renderizava `<EditarDia key={aberto ?? "fechado"}>` e `<FeriadoNaoPrevisto key={naoPrevisto ? "aberto" : "fechado"}>` como irmãos no mesmo fragmento. Com os dois fechados, os dois tinham a key `fechado`. A key era usada para reiniciar o formulário, e trocar a key ao fechar também remontava o modal e cortava a animação de saída.
- Correção: `src/lib/use-ao-abrir.ts` com dois hooks. `useAoAbrir(alvo, aoAbrir)` reinicia o estado do formulário durante a renderização quando o modal abre (padrão "ajustar estado quando a prop muda", sem efeito). `useChaveDeAbertura(prefixo, alvo)` dá uma key estável com prefixo próprio e contador (`recebimento-3`), que só muda ao abrir.
- Os três modais do calendário (dia útil, sábado de reposição e feriado não previsto) agora ficam sempre montados, sem key, e reiniciam ao abrir.
- Mesmo padrão corrigido em `ItensGrid` (`FormItem`), `Ocorrencias` (`Registrar`, `Resolver`, `Ocultar`) e `Estoque` (`RecebimentoModal`, `Descartar`, `Ajustar`) com `useChaveDeAbertura`. As demais ocorrências de `key={... ? ...}` (`WeekPlanner`, `LoginCard`) são keys de `AnimatePresence` com um único filho e estão corretas.
- Teste de componente `tests/unit/calendario-modais.test.tsx` (Vitest + jsdom + Testing Library, adicionados como dependências de desenvolvimento): abre e fecha os modais do calendário duas vezes em sequência e falha em qualquer aviso de key. Contra o código antigo ele reproduz o aviso `Encountered two children with the same key, fechado`.
- E2E: 34 de 37 passaram. As 3 falhas não vêm desta etapa e ficam para a etapa 2: `v2-calendario-itens` (falha também no commit anterior; a semana usada no teste já cai fora do ano letivo do seed), `usuarios` (operador) e `v2-estoque`, que passam quando rodados sozinhos, com ou sem esta mudança.

## v2 — Alterações (ALTERACOES_V2.md)

Fase atual: concluída (v2 fase 9 — revisão final).

| Fase | Descrição                      | Estado    |
| ---- | ------------------------------ | --------- |
| 0    | Diagnóstico                    | concluída |
| 1    | Banco                          | concluída |
| 2    | Domínio                        | concluída |
| 3    | Liquid Glass e modo claro      | concluída |
| 4    | Usuários e permissões          | concluída |
| 5    | Itens, Calendário e ano letivo | concluída |
| 6    | Estoque                        | concluída |
| 7    | Cardápio mensal e Painel       | concluída |
| 8    | Ocorrências, /avaliacao e PDF  | concluída |
| 9    | Revisão final                  | concluída |

### Estado inicial (11/11/2026)

- Havia trabalho de 10/11 não commitado: aba Fornecedores (`Fornecedor`, `Compra`, migração `20261110134420_fornecedores`, `LineChart`, relatório PDF com `pdf-lib`, gráfico do painel trocado por linha). Foi preservado e commitado como ponto de partida antes da v2 (commit `pre-v2`).
- Lint e typecheck limpos. Vitest: 12 arquivos, 112 testes passando. Playwright: 25 testes passando (4,7 min).

### Mapa do código atual

Rotas (`src/app`):

- Públicas: `(auth)/login`, `cookies`. Proxy em `src/proxy.ts` (`ROTAS_PUBLICAS`).
- Autenticadas `(app)`: `painel`, `cardapio`, `itens`, `calendario`, `configuracoes`, `fornecedores` (+ `fornecedores/relatorio` GET PDF). `template.tsx` faz a transição de fluxo.
- `dev/ui` (vitrine, exige login), `not-found`, `error`, `global-error`.

Componentes:

- UI (`src/components/ui`): `GlassView` (classe `.glass`, API do expo-glass-effect), `GlassPanel` (`vidro` ou `forte`), `TopNav`, `Dock`, `Segmented`, `Button`, `Modal`, `Toast`, `Seletor`, `Input`, `Switch`, `Skeleton`, `Spinner`, `Fundo`, `Provedores`, `CabecalhoPagina`, `navegacao.ts` (SECOES), `use-destino.ts`.
- Features: `shell/AppShell` + `shell/Chrome` (barra, dock, busca, notificações, avatar), `LoginCard`, `Painel` (+ `painel/MetricCard`, `Visao`, `MarcarEntregue`, `NumeroAnimado`), `WeekPlanner`, `ItensGrid`, `CalendarioMes`, `Configuracoes`, `CookieBanner`, `Fornecedores`, `LineChart`.
- Vidro antigo usado em: TopNav, Dock, Segmented, Button, Modal, Toast, LoginCard, MetricCard, Visao, Painel, WeekPlanner, CalendarioMes, Configuracoes, CookieBanner, Fornecedores, cookies, error, not-found, Vitrine.

Domínio (`src/domain`, puro): `menu-rules.ts` (R1 a R7, `validarSemana`, `validarDia`, `opcoesDoCampo`, `gerarSemana`), `datas.ts`, `catalogo.ts`, `feriados.ts`, `fornecedores.ts` (moeda, resumo de período).

Servidor (`src/server`): `actions/negocio.ts` (wrapper `protegida`: Origin + sessão + erro genérico), `actions/auth.ts`, `cardapio-service.ts` (`salvarSemana`, `alterarStatus`), `cadastros-service.ts` (item, dia, regras, perfil, senha), `fornecedores-service.ts`, `consultas.ts` (painel, notificações, calendário), `relatorio-pdf.ts`, `sessao-atual.ts`, `auth-service.ts`.

Bibliotecas (`src/lib`): `auth`, `session`, `senha`, `rate-limit`, `cookies`, `cabecalhos` (CSP), `origem`, `auditoria`, `env`, `motion`, `transicao`, `escala`, `db`.

Tabelas (Prisma, SQLite em dev): `Usuario`, `Sessao`, `Item`, `DiaLetivo` (data, letivo, observacao), `Entrega`, `TentativaLogin`, `Auditoria`, `Configuracao` (duas opções de repetição), `Fornecedor`, `Compra`.

Testes: unitários em `tests/unit` (menu-rules, datas, servicos, auth, senha, cookies, cabecalhos, env, segredos, anti-padroes, escala, fornecedores); E2E em `tests/e2e` (auth, cardapio, cookies, animacoes, design-system, troca-senha, fornecedores, zz-capturas).

### O que cada item da v2 altera

| Item                       | Arquivos tocados                                                                                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Banco (fase 1)             | `prisma/schema.prisma`, novas migrações, `prisma/seed.ts`, `src/domain/catalogo.ts`                                                                                                                    |
| Itens dinâmicos, R4/R5     | `src/domain/menu-rules.ts` (já usa `compativelComLanche`; falta aviso de 3 lanches e sábado de reposição), `tests/unit/menu-rules.test.ts`                                                             |
| `gerarMes`, semanas do mês | novo `src/domain/cardapio-mes.ts`, `src/domain/datas.ts`                                                                                                                                               |
| Dias letivos / ano letivo  | novo `src/domain/ano-letivo.ts`; `consultas.ts`; `CalendarioMes.tsx`; `Painel.tsx`; `Configuracoes.tsx`                                                                                                |
| Projeção de estoque        | novo `src/domain/stock-projection.ts` + testes                                                                                                                                                         |
| Liquid Glass               | novo `src/components/ui/LiquidGlass.tsx`, `src/lib/liquid-glass/displacement.ts`; troca em TopNav, Dock, Chrome, LoginCard, MetricCard, Modal, CookieBanner; `globals.css`, `tokens.css`; `dev/ui`     |
| Modo claro                 | `tokens.css`, `globals.css`, `app/layout.tsx` (`data-theme` no servidor), `Fundo.tsx`, `Chrome.tsx` (botão), `Configuracoes.tsx`, nova action de tema                                                  |
| Usuários e permissões      | novo `src/server/usuarios-service.ts`, `actions/negocio.ts` (checagem de papel), `session.ts` (ativo, último acesso), `auth-service.ts` (bloquear inativo), `Configuracoes.tsx`                        |
| Feriado não previsto       | `cadastros-service.ts` (`definirDia`), `CalendarioMes.tsx`, `app/(app)/calendario/page.tsx`                                                                                                            |
| Novo item                  | `cadastros-service.ts`, `ItensGrid.tsx`                                                                                                                                                                |
| Estoque                    | novo `app/(app)/estoque`, `src/server/estoque-service.ts`, `src/components/features/estoque/*`; `cardapio-service.ts` (`alterarStatus` baixa/estorna); `navegacao.ts`; `next.config.ts` (redirect 301) |
| Painel                     | `consultas.ts` (`dadosPainel`), `Painel.tsx`, novo gráfico de gastos                                                                                                                                   |
| Cardápio mensal            | `app/(app)/cardapio/page.tsx`, novo `MonthPlanner.tsx`, `cardapio-service.ts` (`salvarMes`)                                                                                                            |
| Ocorrências                | novo `app/(app)/ocorrencias`, `src/server/ocorrencias-service.ts`, upload em `src/server/anexos.ts`                                                                                                    |
| `/avaliacao`               | novo `app/(publico)/avaliacao`, `src/proxy.ts`, `src/lib/cabecalhos.ts`                                                                                                                                |
| Relatório PDF              | `app/api/relatorios/avaliacoes/route.ts`, `@react-pdf/renderer`                                                                                                                                        |

### Fase 1 — Banco

- Migração `20261111150000_v2_banco` (uma só, não destrutiva): novos campos em `Usuario`, `Item`, `DiaLetivo`, `Entrega`, `Configuracao`; tabelas novas `AnoLetivo`, `Recebimento`, `Lote`, `MovimentacaoEstoque`, `AlertaEstoque`, `Ocorrencia`, `AnexoOcorrencia`. Migração de dados: dias não letivos existentes viram `FERIADO`; `luiscae@ifsp.edu.br` vira ADMIN.
- Verificado em cópia do `prisma/dev.db`: após `migrate deploy`, 16 itens, 14 entregas, 3 fornecedores, 16 cobranças e 50 auditorias preservados; regras de repetição configuradas mantidas.
- Seed: custos de referência e unidade dos 16 itens; feriados nacionais de 2026; ano letivo de exemplo 02/02/2026 a 04/12/2026 (200 dias, recesso em julho); 7 semanas de entregas (5 anteriores entregues, para histórico); dois recebimentos (lotes vencendo em 5 e 20 dias) e a baixa FEFO das entregas feitas; 3 ocorrências da equipe e 25 avaliações. Rodar de novo não duplica (registros de exemplo marcados com `SEED`).
- Testes: lint, typecheck, 112 unitários e 24 E2E passando.

### Fase 2 — Domínio

- `src/domain/stock-projection.ts`: consumo médio (janela de dias letivos, estimativa com histórico curto), simulação dia a dia com FEFO e perdas por validade, ruptura, data limite do pedido, sugestão e estado do aviso (aviso, solicitado, crítico).
- `src/domain/cardapio-mes.ts`: semanas do mês (Semana 1 a 5), `gerarMes` (variando lanches entre semanas, número fixo de tentativas), copiar Semana 1, limpar mês, validação por semana e impacto no estoque.
- `src/domain/ano-letivo.ts` e `src/domain/estoque.ts` (fase 1) ganharam testes.
- Cobertura de 100% exigida no `vitest.config.mts` para `menu-rules`, `stock-projection`, `ano-letivo`, `cardapio-mes` e `estoque`. 182 testes unitários passando.
- E2E: os módulos novos ainda não são importados pelo app; o resultado é o da fase 1 (24 passando). A execução desta fase não rodou porque havia um `npm run dev` aberto no terminal do usuário e o Next 16 não aceita dois `next dev` na mesma pasta.
- `prisma/dev.db` migrado com `migrate deploy` (backup em `prisma/dev.db.bak-pre-v2`), para o servidor de desenvolvimento do usuário continuar funcionando com o cliente Prisma novo.

### Fase 3 — Liquid Glass e modo claro

- `src/components/ui/LiquidGlass.tsx`: variantes `regular` e `clear`, `radius`, `as`, `interactive`, `refraction`. Camadas: refração (`backdrop-filter: url(#lg-id) blur(2px) saturate(160%)`), tinta, brilho que segue o ponteiro (ou a inclinação no celular, quando o navegador permite sem pedir), reflexo especular por máscara + gradiente cônico que gira com o ponteiro, sombra dupla. Elástico no press com mola em CSS `linear()` (bounce 0.3, 250ms).
- `src/lib/liquid-glass/displacement.ts`: mapa calculado por física (perfil squircle convexo, Snell com índice 1.5, faixa de 16% do menor lado), campo de distância do retângulo arredondado, cache por largura×altura×raio; `ResizeObserver` com debounce de 100ms regera.
- Refração só no Chromium (detectado em execução; classe `lg-refraction`). Safari e Firefox: centro limpo (`blur(6px) saturate(180%)`) com reflexo, brilho e elástico. Transparência reduzida ou alto contraste: fundo sólido com borda. Movimento reduzido: sem brilho móvel, sem elástico, sem o "esticar" dos indicadores.
- Aplicado em: barra superior (regular), indicador da aba (clear, desliza com `layoutId` e estica `scaleX` 1.15 no meio), dock (regular; o item ativo também estica), botões redondos/`IconButton` (clear), card de login, cards de métrica, modais e banner de cookies (regular). O `.glass` restante (botões, segmentado, toasts) usa o material sem refração (6px); tabelas, gráficos e formulários seguem na superfície forte.
- `/dev/ui`: faixa listrada e foto com vidro antigo, LiquidGlass com refração e fallback. No Chrome as listras entortam nas bordas (verificado por captura de tela e por E2E).
- Modo claro: tokens com `light-dark()` em `src/styles/tokens.css` (uma definição por cor); `data-theme="light"|"dark"` fixa o `color-scheme`, sem atributo = Sistema. `Usuario.tema` lido no layout raiz (HTML já chega com o tema, sem piscar); `/avaliacao` ignora a preferência. Botão sol/lua na barra e escolha completa em Configurações → Aparência. Troca com cruzamento de 200ms (View Transitions, tipo `tema`).
- Cores fixas dos componentes trocadas por tokens (`tinta`, `solido`, `sobre-solido`, `menu`, `veu`, `campo`, `accent-text`, séries de gráfico).
- E2E `tests/e2e/tema-vidro.spec.ts`: refração ativa no Chromium e fallback com 6px; chrome com LiquidGlass; tema persistido e devolvido pelo servidor; axe (WCAG 2 AA) sem violações no painel e em Configurações, nos dois temas.
- O servidor dos testes E2E usa `NEXT_DIST_DIR=.next-e2e` (`distDir` no `next.config.ts`): a suíte roda mesmo com um `npm run dev` aberto.
- Não verificado: Safari real (o Playwright do projeto só tem Chromium). O caminho de fallback é o mesmo usado no teste do `/dev/ui`.

### Fase 4 — Usuários e permissões

- `src/server/usuarios-service.ts`: listar, criar (senha temporária de 12 caracteres de gerador criptográfico, sem caracteres ambíguos, mostrada uma vez com botão copiar; `deveTrocarSenha = true`), desativar (encerra todas as sessões), reativar, trocar papel e gerar nova senha temporária (encerra as sessões). O admin não se desativa e o último admin ativo não perde o papel.
- Página `/configuracoes/usuarios` (atalho em Configurações só para admin); para operador a página responde com a 404.
- Sessão: usuário inativo não entra (mesma mensagem genérica) e sessões dele deixam de valer; o login grava `ultimoAcessoEm`.
- `protegida` (Server Actions) ganhou a opção `papel: "ADMIN"`, com auditoria `acesso_negado`. Aplicada nas actions novas de usuários e nas antigas de itens, calendário e regras.
- Testes: `tests/unit/usuarios.test.ts` (7) e `tests/e2e/usuarios.spec.ts`: cadastro com senha temporária, troca obrigatória no primeiro acesso, desativação derrubando a sessão; operador sem atalho, com 404 pela URL e com a action recusada quando chamada direto por `fetch` com a sessão dele (a requisição real do admin é reenviada).

### Fase 5 — Itens, Calendário e ano letivo

- Itens: botão "Novo item" e edição completa (nome, categoria no cadastro, unidade, custo de referência em R$, "Pode acompanhar lanche" só para bebida). Nada é apagado: desativar tira dos seletores. Aviso "São necessários ao menos 3 lanches ativos..." no topo de Itens. Controles escondidos para operador.
- Calendário: contador "N de 200 dias letivos cumpridos · M restantes" e total planejado do ano; aviso quando o ano fica abaixo da meta. Botão "Cadastrar feriado não previsto" (data, motivo, observação), com prévia do dia: avisa que a entrega planejada será cancelada ou bloqueia se já foi entregue. Dia não letivo pode ser feriado ou recesso; sábado vira reposição com lanche ou biscoito. Cores e legenda por tipo (feriado, não previsto, recesso, reposição).
- Configurações (admin): ano letivo (início, fim, meta) e "Escola e estoque" (nome da escola, alunos por dia, prazos de validade, antecedência do pedido, janela da média, cobertura da sugestão, turmas).
- Servidor: `src/server/calendario-service.ts` (prévia, feriado não previsto, reposição), `src/server/configuracoes-service.ts` (ano letivo, configurações gerais), `criarItem` e `atualizarItem` ampliado; consultas `resumoDoAno`, `carregarConfiguracao`, calendário com sábado de reposição. Todas as mutações só para admin, com Zod, Origin e auditoria.
- A projeção de estoque é calculada na leitura (fase 6): um feriado novo já entra na próxima projeção, sem cache para invalidar.
- Testes: `tests/unit/calendario.test.ts` (7) e `tests/e2e/v2-calendario-itens.spec.ts` (feriado não previsto cancela a entrega e baixa o contador; sábado de reposição repõe; item novo; operador sem os botões).

### Fase 6 — Estoque

- Aba **Estoque** (`/estoque`, ícone `Boxes`) no lugar de Fornecedores; `/fornecedores` e subcaminhos redirecionam com 301. Fornecedores: painel lateral (lista, cadastro, ativo) e campo do recebimento (com "Novo fornecedor").
- `src/server/estoque-service.ts`: recebimento (cada linha vira lote + ENTRADA; data não futura; fecha alerta de reposição), baixa FEFO automática ao marcar "Entregue" (principal e bebida, quantidade da entrega ou `alunosAtendidosPorDia`), estorno nos mesmos lotes ao desmarcar, refaz a baixa se a quantidade mudar, estorno de recebimento (admin, movimentação inversa), descarte por lote (vencido, avariado, outro), ajuste (admin, motivo obrigatório) e "Marcar como solicitado". `MovimentacaoEstoque` só recebe inserções; o saldo é sempre a soma.
- Estoque insuficiente bloqueia "Marcar como entregue" com "Estoque insuficiente de X: N disponíveis, M necessários." e atalhos "Registrar recebimento" e "Ajustar estoque" (admin), no Painel e no Cardápio.
- `src/server/estoque-consultas.ts`: situação por item (saldo, consumo médio, cobertura, ruptura, data limite, sugestão, próxima validade, estado), alertas (reposição com sugestão, vencidos, validade em 7 e 30 dias, risco de perda) e série diária do gráfico agregada no banco (`groupBy` por item e data), com a projeção depois de hoje.
- Tela: cabeçalho com "Registrar recebimento" e "Fornecedores"; faixa de alertas; gráfico SVG próprio (linha desenha em 400ms, troca de filtro anima a forma, projeção tracejada até a ruptura com ponto, linhas de "Hoje" e da data limite do pedido, triângulos de recebimento, dica com quantidades); filtros em pílula na URL (`?modo=produto&itens=...&periodo=...&de=...&ate=...`); tabela de saldo ordenada por menor cobertura, linha abre o detalhe do item; abas "Lotes e validade", "Movimentações" e "Recebimentos".
- Sino da barra superior com os alertas de estoque.
- Seed: o primeiro lote cobre o histórico e o cardápio planejado mais uma folga variada (nenhuma entrega fica sem estoque; folgas pequenas geram avisos de reposição).
- Testes: `tests/unit/estoque-service.test.ts` (11); `tests/e2e/v2-estoque.spec.ts` (redirecionamento, alerta de validade do seed, recebimento de 500 sucos de laranja e saldo subindo, linha tracejada, filtros na URL, aviso de reposição e "Marcar como solicitado", baixa ao marcar a entrega de hoje); `tests/e2e/fornecedores.spec.ts` adaptado ao novo fluxo.

### Fase 7 — Cardápio mensal e Painel

- Cardápio: visão padrão **Mês** (`MonthPlanner`) com Semana 1 a 4 (e 5), rótulo "Semana 2 · 09/11 a 13/11", colunas seg a sex (e sábado quando há reposição), dias do mês vizinho esmaecidos e só leitura (contam na R4), não letivos marcados, entregues só leitura. "Gerar mês", "Copiar Semana 1 para as demais", "Limpar mês" (com confirmação) e "Salvar mês" (`src/server/cardapio-mes-service.ts`: uma transação, só se todas as semanas forem válidas). Problemas por célula e no rótulo ("Semana 3 · 1 problema"); impacto no estoque ao gerar e ao salvar. Navegação por mês com setas e "Mês atual"; controle Mês/Semana no cabeçalho. A visão Semana continua em `?semana=` e passou a mostrar o sábado de reposição.
- Painel: cards Entrega de hoje, **Última entrega** (último dia letivo antes de hoje, com status e quantidade, ou "Sem registro de entrega em dd/mm" + "Registrar"), **Dias letivos** (N de 200) e **Alertas de estoque**. **Gráfico de gastos** no lugar do gráfico de entregas: barras empilhadas por mês do ano letivo e categoria, Consumo (custo dos lotes baixados) ou Compras (recebimentos e cobranças antigas), projeção tracejada do mês atual pelo cardápio planejado, dica por categoria e total, e ao lado gasto do mês, variação sobre o mês anterior e custo por aluno por dia letivo. Somas feitas no banco (`src/server/painel-consultas.ts`).
- "Próximas entregas" continua; o controle Semana/Mês do Painel (lembrado no cookie de preferências) passou a escolher o período dessa coluna. Card de alertas com link para `/estoque`.
- Domínio: `ultimoDiaLetivoAntes` (numa segunda, a sexta) e `validarMes` passa a apontar como pendência todo dia letivo do mês sem cardápio.
- Gráfico do Estoque: o desenho inicial usava `pathLength` com `non-scaling-stroke`, o que cortava as linhas antes de "Hoje"; trocado por revelação com `clipPath`.
- Testes: `tests/e2e/v2-painel-cardapio.spec.ts` (última entrega igual ao dia letivo anterior calculado pelo domínio, dias letivos, gastos Consumo/Compras; mês inteiro gerado em um clique, válido, salvo e limpo). "Numa segunda, a sexta" é coberto no teste unitário (o servidor usa a data real).

### Fase 8 — Ocorrências, /avaliacao e PDF

- Aba **Ocorrências** (`/ocorrencias`, ícone `MessageSquareWarning`): 4 números do período (abertas, nota média dos alunos, total de avaliações, item com pior nota), filtros na URL (origem Equipe/Alunos/Todas, período, item, tipo, gravidade, nota, status), lista unificada com rótulo da origem. "Registrar ocorrência" com data, entrega do dia preenchida, item afetado (principal ou bebida), tipo, gravidade, descrição (até 1.000), lote sugerido pelos lotes baixados naquela entrega, quantidade afetada e até 3 fotos. Status Aberta, Em análise, Resolvida ("O que foi feito"). "Descartar N unidades do lote X" cria o descarte ligado à ocorrência. Admin oculta avaliação com motivo (fora das médias e do PDF, registrado na auditoria).
- Fotos (`src/server/anexos.ts`): tipo pelo conteúdo (assinatura JPEG/PNG/WebP), até 5 MB, reencodadas em WebP (remove EXIF e localização), miniatura de 320px, gravadas em `armazenamento/ocorrencias` (fora de `public`, ignorado pelo git) e servidas só para quem está logado em `/api/anexos/:id`.
- **`/avaliacao`** pública (`src/app/(publico)/avaliacao`): layout próprio sem barra, dock, banner de cookies ou qualquer link; card Liquid Glass; lanche de hoje ou do último dia letivo (até 3); estrelas de 1 a 5, chips, comentário com contador, turma opcional; "Avaliação enviada. Obrigado." com check desenhado; "Sua avaliação é anônima." O proxy libera só essa rota.
- Anti-abuso e LGPD (`src/server/avaliacao-service.ts`): nada de nome, e-mail, matrícula ou telefone; IP guardado só como hash HMAC com sal diário, apagado após 30 dias; limite de 3 envios por hash por dia; honeypot; tempo mínimo de 3 s com token assinado pelo servidor; Origin conferido; cookie estritamente necessário `avaliacao_enviada` (HttpOnly, até o fim do dia) contra repetir a mesma entrega; comentários sempre exibidos como texto.
- **Relatório PDF** (`GET /api/relatorios/avaliacoes`, `@react-pdf/renderer`, Inter de `@fontsource/inter`): capa, resumo (total, média, distribuição 1 a 5, ocorrências por tipo e gravidade), média por item do pior ao melhor, pontos mais citados, ocorrências da equipe, comentários por item e data, rodapé com página. Opções "Incluir comentários", "Incluir ocorrências da equipe" e "Incluir fotos" (miniaturas em JPEG). Nome `relatorio-avaliacoes-AAAA-MM-DD_a_AAAA-MM-DD.pdf`; auditoria a cada geração. Um mês do seed: 21 KB.
- Configurações (admin): link da avaliação e "Baixar QR code (PNG)" (`/api/qrcode-avaliacao`).
- Testes: `tests/unit/ocorrencias.test.ts` (5), `tests/unit/avaliacao.test.ts` (8: token, hash diário, limite, honeypot, cookie, limpeza de 30 dias, registro, resolução, ocultação, foto falsa e limite de fotos); `tests/e2e/v2-ocorrencias.spec.ts` (avaliação em 375px sem login, sem links nem banner, cookie HttpOnly, aparece em Ocorrências com o comentário escapado; ocorrência com foto servida como WebP; PDF com menos de 2 MB; rotas internas e PDF exigem login).

### Fase 9 — Revisão final

- Contraste AA verificado com axe em todas as telas internas (Painel, Configurações, Estoque, Cardápio, Ocorrências, Itens, Calendário) e na avaliação pública, nos temas claro e escuro. Corrigidos: células do mês vizinho no cardápio mensal e fins de semana do Calendário (esmaecidos por opacidade, o que derrubava o contraste; o do Calendário vinha da v1) e o rótulo das estrelas em Ocorrências.
- Textos novos revisados: sem emojis, exclamações ou frases de efeito (`tests/unit/anti-padroes.test.ts` cobre o código todo). Animações novas dentro do mapa; exceções documentadas no `CLAUDE.md` (desenho do gráfico em 400ms, mola de 250ms do elástico).
- Desempenho com um ano letivo inteiro (banco descartável: 200 entregas, 198 entregues com baixa FEFO, recebimentos mensais): consultas do Painel 45 ms, do Estoque com o gráfico do ano 32 ms, do Cardápio do mês 2 ms (servidor, segunda execução). Tudo agregado no banco.
- `README.md` e `CLAUDE.md` atualizados com as regras da v2.

### Checklist de aceite (v2)

Verificado em 12/11/2026. Números: 232 testes unitários (22 arquivos), 37 testes ponta a ponta.

#### Visual

- [x] Barra, dock, botões redondos, login, cards e modais usam `LiquidGlass`; centro nítido, refração nas bordas no Chrome (E2E confere o filtro SVG e a captura do `/dev/ui` mostra as listras entortando), reflexo especular e brilho que segue o ponteiro.
- [x] Indicador ativo desliza com efeito elástico (mola + `scaleX` 1.15 no meio do trajeto). Sem teste automático do "esticar"; conferido no código e em uso.
- [x] Modo claro, escuro e sistema, sem piscar ao carregar (HTML já vem com `data-theme` do servidor, E2E), contraste AA nos dois (axe).
- [~] Fallback com transparência reduzida e sem refração: E2E confere `blur(6px)` fora do Chromium no `/dev/ui`. Não testado em Safari ou Firefox reais (o Playwright do projeto só tem Chromium).

#### Estoque

- [x] Aba Fornecedores substituída por Estoque, sem perda de fornecedores (redirecionamento 301, migração preservou os dados).
- [x] Recebimento com vários produtos, lote, validade e custo (unitário e E2E).
- [x] Baixa automática FEFO ao marcar entrega, estorno ao desmarcar, saldo nunca negativo (unitário; E2E vê o saldo cair).
- [x] Avisos de validade em 30 e 7 dias e de vencidos, no Estoque, na barra superior e no Painel.
- [x] Aviso de reposição 30 dias antes da ruptura projetada, com sugestão de quantidade (unitário e E2E, incluindo "Marcar como solicitado").
- [x] Gráfico em linha dia × quantidade, projeção tracejada, filtros por produto, categoria e datas na URL.

#### Demais abas

- [x] Painel com última entrega (dia letivo anterior; "numa segunda, a sexta" no teste unitário) e gráfico de gastos Consumo/Compras.
- [x] Cardápio mensal com Semana 1 a 4 (e 5), regra R4 respeitada nas semanas que cruzam meses (unitário com 300 sementes; E2E gera e salva um mês).
- [x] Feriado não previsto pelo botão, contador de 200 dias letivos e reposição (E2E).
- [x] Novos itens em qualquer categoria, R5 pelo campo `compativelComLanche`.
- [x] Usuário atual é admin e cadastra usuários; operador com acesso restrito (E2E: nem por URL nem por chamada direta à action).

#### Ocorrências e avaliação

- [x] Registro de ocorrência com fotos e descarte ligado ao lote.
- [x] `/avaliacao` pública, anônima, sem links para o sistema, com anti-abuso (E2E em 375px; unitários do anti-abuso).
- [x] Avaliações dos alunos na mesma aba das ocorrências, com filtro de origem.
- [x] PDF do período com resumo, notas por item, ocorrências e comentários, menos de 2 MB (21 KB para o mês do seed).

#### Qualidade e segurança

- [x] Todos os testes antigos e novos passando. Três testes antigos foram ajustados sem mudar o que verificam: seletor do card de login (`animacoes`), `.map(tipoDoDia)` (assinatura nova) e o E2E de Fornecedores (reescrito para o fluxo do Estoque, já que a aba foi substituída).
- [~] gitleaks: não instalado nesta máquina (roda no CI e no pre-commit quando instalado). `npm audit --omit=dev`: 0 vulnerabilidades; nas ferramentas de desenvolvimento há 7 moderadas, nenhuma alta.
- [x] Toda mutação nova com Zod, sessão, papel, Origin e auditoria (o envio público da avaliação não tem sessão nem papel por natureza: tem Origin, Zod e anti-abuso).
- [x] Painel, Estoque e Cardápio com um ano letivo de dados: consultas em 45, 32 e 2 ms. O tempo total de página em produção não foi medido nesta máquina (o servidor de desenvolvimento compila sob demanda).

### Decisões

- `Compra` (cobranças da aba Fornecedores de 10/11) não vira estoque: as cobranças registravam o que já foi consumido, e convertê-las em lotes inflaria o saldo. A tabela fica preservada; o gráfico de gastos em modo "Compras" soma recebimentos e essas cobranças antigas.
- `Calendario` (domínio) passa a aceitar `"LANCHE"`/`"BISCOITO"` além de `true`/`false`: marca um sábado letivo de reposição e o tipo de entrega dele. `tipoDoDia`, `ehLetivo`, `validarSemana` e `gerarSemana` usam isso; o sábado entra na semana ISO dele (regra R4).
- Os limites do ano letivo valem para o contador de dias e para a projeção de estoque (que simula só até o fim do ano). A regra R1 continua vindo do calendário: um dia útil fora do ano letivo não é bloqueado no cardápio. Bloquear quebraria o planejamento de quem ainda não cadastrou o ano letivo.
- "Cumpridos" no contador = dias letivos anteriores a hoje; hoje conta como restante.
- O gerador de semana mantém a mensagem antiga quando faltam lanches (teste existente). O aviso "São necessários ao menos 3 lanches ativos..." vem de `avisoCatalogo()` e aparece na interface (Itens e Cardápio).
- `Entrega.quantidade` nulo significa "usar `Configuracao.alunosAtendidosPorDia`" (padrão 300). Assim mudar a configuração vale para as entregas planejadas sem reescrever cada uma.
- "Um alerta aberto por item + tipo" e "um ano letivo ativo" são garantidos no serviço (SQLite sem índice parcial no Prisma).
- Na visão do mês, dia vazio do mês vizinho não é pendência do mês (`validarMes` filtra), mas os itens dele contam para a R4.
- Impacto no estoque fala em "bebidas", "lanches" e "biscoitos" (o exemplo do prompt diz "sucos"; nem toda bebida é suco).
- `light-dark()` só aceita cores: o brilho da foto de fundo (número) é definido por seletor de tema.
- `contain: paint` fica nas camadas internas do vidro, não no elemento: no elemento ele cortaria os tooltips do dock e os menus dentro de modais.
- Permissões: além do que o prompt lista (Usuários, ano letivo, estorno e ajuste), ficaram só para admin as alterações de itens, do calendário e das configurações gerais. O operador registra entregas, recebimentos e ocorrências, planeja o cardápio e muda perfil, senha e tema próprios.
- `troca-senha.spec.ts` falhou nas suítes completas das fases 4 e 6. Causa: o wrapper `protegida` revalidava as páginas mesmo quando a ação falhava; a revalidação re-renderiza a página e reinicia o formulário depois que a pessoa já começou a corrigir (o teste preenchia os campos e eles eram apagados). Correção na fase 6: só revalida quando a ação dá certo.
- Rotas dinâmicas com streaming devolvem status 200 mesmo com `notFound()`; o teste verifica a página 404 e a ausência de dados.
- "A entrega será cancelada": a entrega planejada no dia do feriado é removida (como já acontecia ao marcar dia não letivo), e a auditoria guarda o que estava planejado. Manter o registro como CANCELADA deixaria uma entrega num dia não letivo, o que a regra R1 proíbe.
- Sábado de reposição fora do ano letivo não conta para a meta (o contador só olha o intervalo do ano).
- Item que nunca teve recebimento ainda não é controlado no estoque: marcar "Entregue" não o bloqueia (a tabela mostra "Sem recebimento"). A partir do primeiro lote, o saldo nunca fica negativo. Isso mantém o teste antigo de status (sem estoque) e permite começar a usar o estoque aos poucos.
- Estorno de recebimento só quando nada do recebimento foi usado ou descartado; caso contrário, ajuste de estoque.
- Item sem histórico e fora do cardápio planejado tem consumo estimado zero (o cardápio diz que ele não será usado).
- O serviço e o PDF antigos de cobranças (`fornecedores-service`, `relatorio-pdf.ts`) ficaram no servidor com seus testes, como histórico da tabela `Compra`; a tela deles saiu. O E2E antigo de Fornecedores foi reescrito para o fluxo novo (o prompt substitui a aba).
- Períodos do gráfico: "30 dias" e "90 dias" são centrados em hoje (metade passada, metade projeção); padrão 90 dias.
- Projeção tracejada do mês atual só no modo Consumo: o cardápio planejado indica consumo, não compras.
- Custo por aluno por dia letivo = consumo do ano ÷ refeições entregues (soma das quantidades das entregas feitas).
- Limpar mês e salvar remove o cardápio dos dias editáveis; dias vazios são permitidos no salvar, dias preenchidos pela metade não.
- Envio da avaliação pública não passa por `protegida` (não há sessão nem papel): tem Origin, Zod e o anti-abuso próprio. Não grava auditoria por envio, para a tabela não virar registro de alunos; as ocultações sim.
- O segredo do hash do IP e do token da avaliação é o `AUTH_PEPPER`; sem ele (desenvolvimento), um valor fixo local.
- `sharp` foi instalado na 0.34 e acusou alerta alto (libvips); atualizado para 0.35.5: `npm audit --omit=dev` sem vulnerabilidades.
- Limite de corpo das Server Actions subiu para 16 MB (3 fotos de 5 MB).
- `tests/e2e/zz-capturas.spec.ts` é um script de capturas de tela de uma sessão anterior (grava em pasta temporária), não um teste e não versionado. Fica fora dos commits e da suíte (`testIgnore` no `playwright.config.ts`); pode ser apagado.

## v1

Fase atual: concluída (fase 10 — revisão final e documentação).

| Fase | Descrição                    | Estado    |
| ---- | ---------------------------- | --------- |
| 0    | Projeto base                 | concluída |
| 1    | Regras de negócio            | concluída |
| 2    | Banco e seed                 | concluída |
| 3    | Autenticação e sessão        | concluída |
| 4    | Design system                | concluída |
| 5    | Shell e login                | concluída |
| 6    | Telas de negócio             | concluída |
| 7    | Animações                    | concluída |
| 8    | Cookies e LGPD               | concluída |
| 9    | Endurecimento                | concluída |
| 10   | Revisão final e documentação | concluída |

### Melhorias de 10/11/2026

- Animações revisadas: fundo não anima mais o desfoque entre rotas (causava travamento); removido o contorno "shell" esticado do login; indicadores de aba com mola mais longa e otimistas.
- Tela de carregamento curta após o login (card sai, barra de progresso, painel pré-carregado, conteúdo sobe).
- Vidro Liquid Glass (equivalente web do `expo-glass-effect`) em barras e botões; `GlassView` com a mesma API.
- Transição "Fluxo" de 2s entre abas via View Transitions, com direção pela posição da aba. Navegadores sem View Transitions trocam sem animação.
- Segurança: `/dev` exige login; 404 personalizada; contagem regressiva no bloqueio de login; limite por IP (20 falhas em 15 min); teste que impede segredo no código de cliente; sem source maps públicos.

### Checklist final

Verificado em 06/11/2026. Números: 92 testes unitários, 19 testes ponta a ponta.

#### Regras de negócio

- [x] Segunda, quarta e sexta aceitam apenas Lanche + Bebida; terça e quinta apenas Biscoito + Bebida (unitário e serviço).
- [x] Nenhum lanche se repete na mesma semana, inclusive com feriado (unitário, serviço e E2E).
- [x] Vitamina e Achocolatado nunca em dia de Lanche, nem por chamada direta ao serviço (`tests/unit/servicos.test.ts`).
- [x] Dia não letivo não aceita entrega; marcar feriado remove a entrega planejada (serviço e E2E).
- [x] "Gerar semana" sempre produz semana válida (2.000 gerações nos testes, com e sem feriados).

#### Segurança

- [x] Login `luiscae@ifsp.edu.br` / senha do `.env` funciona em desenvolvimento (E2E).
- [~] Nenhuma senha ou chave em texto puro no repositório. Busca manual sem achados; gitleaks não está instalado nesta máquina e roda apenas no CI.
- [x] Senhas em Argon2id com parâmetros OWASP (m=19456, t=2, p=1), conferido no hash gravado.
- [x] Cookie de sessão com HttpOnly, Secure, SameSite=Lax e prefixo `__Host-` em produção (verificado no build de produção).
- [x] Bloqueio após 5 tentativas erradas; mensagem genérica.
- [x] Cabeçalhos presentes; CSP sem `unsafe-inline` em scripts (`curl -sI` no build de produção).

#### Cookies e LGPD

- [x] Banner com Aceitar, Recusar e Personalizar de mesmo peso (E2E compara os estilos).
- [x] Nenhum cookie opcional antes do consentimento (E2E).
- [x] Página `/cookies` e link para revogar a escolha (rodapé, Configurações, política).

#### Design e animação

- [x] Layout segue o vídeo de referência: fundo fotográfico, vidro fosco, pílula superior, dock lateral.
- [x] Zero emojis, frases de efeito, gradiente roxo ou ícone de brilho (`tests/unit/anti-padroes.test.ts`).
- [x] Botões com hover, press, foco e carregamento.
- [x] Transição do login para o painel sem tela branca.
- [x] Nenhuma animação de interface acima de 300ms, exceto a entrada do login (600ms).
- [x] `prefers-reduced-motion` e `prefers-reduced-transparency` respeitados (E2E para movimento; CSS para transparência).
- [x] Contraste AA (axe sem violações) e navegação por teclado nos componentes (E2E).
- [x] Funciona em 375px, 768px e 1440px (inspeção visual das cinco telas nas três larguras).

#### Qualidade

- [x] Lint, typecheck, testes unitários e E2E passando.
- [~] Lighthouse acima de 90. Acessibilidade e Boas práticas: 100 em todas as telas medidas. Desempenho (perfil móvel com CPU 4x mais lenta): login 90 a 95, cardápio 81 a 92, painel 76 a 87, variando entre execuções na mesma build. O LCP observado sem limitação é de 0,6 a 0,8s; o que pesa é a hidratação do React/Next no CPU limitado.
- [x] README completo e `.env.example` documentado.

### Observações

- Next.js 16 renomeou `middleware.ts` para `proxy.ts`. O arquivo é `src/proxy.ts`: valida a sessão no banco a cada requisição, renova o cookie, impõe a troca de senha obrigatória e aplica a CSP com nonce.
- Prisma 7 exige driver adapter; em desenvolvimento usa `@prisma/adapter-libsql` sobre arquivo SQLite. O README descreve a troca para PostgreSQL.
- `prisma migrate reset` pede consentimento explícito do usuário quando executado por um agente de IA. A fase 2 foi validada com `migrate deploy` + seed em banco descartável; `npm run db:reset` continua disponível para uso manual.
- Contraste: branco sobre `--accent` (#2F7BF6) dá 3.97:1 e reprova AA. O botão primário usa `--accent-fill` (#2A6FDD, mesmo tom a 90% de brilho, 4.76:1); `--accent` continua no foco, indicadores e gráfico. A foto de fundo foi escurecida para 50% de brilho para o texto secundário passar AA sobre o vidro no ponto mais claro (4.56:1).
- Desempenho: entradas do login e dos cards do painel são animações CSS (começam no primeiro quadro, sem esperar hidratação); o Motion é carregado com `LazyMotion`; o painel é renderizado no servidor com ilhas de cliente.
- A troca de página anima a entrada (fade + y 8) só em navegações no cliente; na primeira carga o conteúdo já vem visível do servidor. Animação de saída entre rotas não é confiável no App Router e foi omitida.
- E2E usa banco próprio (`prisma/e2e.db`), recriado a cada execução pelo `tests/e2e/global-setup.ts`, que também cria um usuário com troca de senha obrigatória. Feche qualquer `next dev` antes de `npm run test:e2e`.
- `npm audit --omit=dev`: 0 vulnerabilidades. Há 8 moderadas em ferramentas de desenvolvimento (minimatch via ESLint), nenhuma alta.
