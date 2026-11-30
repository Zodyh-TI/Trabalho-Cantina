# Relatório — simulação de uso, ataques e correções (27/11/2026)

## Resumo

Ambiente isolado: build de produção (`next start`, `NODE_ENV=production`) com banco próprio
`prisma/sim.db`. O `dev.db` não foi tocado. Cinco frentes de teste, todas rodadas **antes**
e **depois** das correções:

| Frente                                                                     | Antes                                                    | Depois                                     |
| -------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------ |
| Navegadores reais (8 da equipe + 24 alunos + 1 curioso, 150 s)             | 8 problemas (1 exceção real no celular)                  | **0 problemas** em 432 ações               |
| Carga (40 logins simultâneos, 40 usuários navegando e salvando, 60 alunos) | 0 erros em 1.182 requisições                             | **0 erros** em 1.304 requisições           |
| Corridas (mesma ação em várias abas ao mesmo tempo)                        | 10 ok, 1 aviso                                           | **11 ok**                                  |
| Ataques de segurança (24 verificações)                                     | 2 falhas                                                 | 0 falhas atrás do proxy, 1 aviso (ver S24) |
| Largura no celular (11 telas, 390 px)                                      | 2 telas quebradas (Estoque 510 px, Ocorrências 3.937 px) | **11 de 11 ok**                            |

Lint, typecheck e testes unitários passam (270, eram 267). Suíte E2E original (Playwright): **44 de 44 passam** com as correções.

## Chaves de API e segredos

**Estão protegidos.** Verificado na simulação (S10–S12):

- Nenhum valor de `AUTH_PEPPER`, `PRONTUARIO_PEPPER`, `PRONTUARIO_KEY` ou `DATABASE_URL`
  aparece nos 32 arquivos que o navegador baixa nem no HTML de 8 telas (públicas e logadas).
- Nenhum `senhaHash`, `tokenHash`, `prontuarioHash` ou `ipHash` vaza para o navegador.
- `/.env`, `/prisma/*.db`, `/.git/config`, `/package.json` e tentativas de path traversal não
  entregam nada. Sem source maps públicos.
- `.env` nunca foi commitado (histórico do git conferido); gitleaks no pre-commit e no CI.
- Não há chaves de serviços externos no projeto (o app não chama APIs de terceiros).

## O que foi alterado

### 1. Bloqueio de força bruta burlável trocando o IP (grave)

**Achado (S08 e S22).** `ipDaRequisicao` usava a **primeira** entrada do `X-Forwarded-For`,
que o cliente escreve como quiser. Mandando um IP falso diferente a cada tentativa, 30 senhas
seguidas na mesma conta passaram sem nenhum bloqueio. O mesmo valia para o limite de 30
avaliações por minuto. Confirmado também atrás de um proxy reverso igual ao de produção.

**Correção.**

- `src/lib/origem.ts`: o IP é a entrada que o **proxy reverso acrescenta** (a N-ésima do fim,
  com `PROXIES_CONFIAVEIS`, padrão 1, documentado no `.env.example`).
- `src/lib/rate-limit.ts`: novo limite **por conta, de qualquer IP**: 10 falhas em 15 min
  bloqueiam a conta. Ele barra força bruta distribuída mesmo sem proxy. Os limites antigos (5
  por e-mail + IP e 20 por IP) continuam valendo. Não foi preciso migração, porque o índice
  existente já cobre a consulta.
- `tests/unit/auth.test.ts`: o teste antigo exigia o comportamento vulnerável e foi trocado.
  Há também um teste novo do limite por conta.

**Depois.** Atrás do proxy, 34 de 34 envios forjados foram barrados e a força bruta foi bloqueada.
Sem proxy, a força bruta no login também é barrada (21 de 30 tentativas, pelo limite por
conta). Já o limite da avaliação continua burlável sem proxy, porque não existe IP confiável
quando o app fica exposto direto. **Em produção o app precisa ficar atrás de um proxy**
(nginx, Caddy ou Cloudflare), que de qualquer forma é necessário para o HTTPS.

### 2. Tela de Ocorrências e Estoque quebradas no celular

**Achado.**

- Um aluno que cola um link ou digita uma "palavra" longa (até 500 caracteres, o que a
  validação permite) deixava a tela de Ocorrências da equipe com **3.937 px de largura** no
  celular. O navegador afastava o zoom e a tela ficava ilegível. Qualquer aluno conseguia
  provocar isso, por acidente ou de propósito.
- No Estoque, o seletor "Saldo / Lotes e validade / Movimentações / Recebimentos" tem 476 px
  e não cabia em 390 px. A página inteira alargava e **o dock de navegação e o avatar
  sumiam da tela**.

**Correção.**

- `src/app/globals.css`: `overflow-wrap: break-word` no corpo. Palavras gigantes quebram
  linha. Isso não muda a largura mínima das tabelas, que já rolam de lado.
- `src/components/ui/Segmented.tsx`: `max-w-full overflow-x-auto`. Com opções demais, o
  controle rola de lado. No computador ficou idêntico, conferido por captura de tela.
- Novo `tests/simulacao/celular.mts` mede as 11 telas e grava um comentário gigante de propósito.

### 3. Exceção no console ao trocar de aba no celular

**Achado.** Quando a tela muda de tamanho no meio da transição de 2 s entre abas (teclado
fechando, rotação), o Chromium cancela a View Transition com a mensagem nova
"Transition was aborted because of invalid state. Viewport size changed". O React só
reconhece a mensagem antiga, sem o sufixo, e o erro virava exceção global. Isso viola a regra
v3 de "console limpo". A navegação em si funcionava.

**Correção.** `src/lib/transicao-abortada.ts` reconhece só esses cancelamentos.
`src/components/ui/Provedores.tsx` impede que eles virem exceção global. Erros de verdade
continuam aparecendo, e isso está coberto por `tests/unit/transicao-abortada.test.ts`.
Reprodução em `tests/simulacao/repro-viewport.mts`: antes falhava, agora "Console limpo".

### 4. Cadastro duplicado em duas abas devolvia erro interno

**Achado (C09).** Ao criar o mesmo usuário em 5 abas, 1 foi criado e as outras 4 receberam
"Não foi possível concluir. Tente de novo." (exceção de índice único) em vez de
"Já existe um usuário com esse e-mail.". A janela é larga porque o hash Argon2 da senha
temporária fica entre a checagem e a gravação.

**Correção.** Novo `src/lib/db-erros.ts`. Usuário, item (criar e renomear) e fornecedor
tratam a violação de índice único com a mesma mensagem da checagem.

### 5. Reforço contra corrida no estoque (preparação para PostgreSQL)

**Situação.** No SQLite, as corridas **não se reproduziram**: 6 abas registrando a mesma
entrega baixaram o estoque uma vez só, e 5 descartes simultâneos não deixaram saldo negativo.
O adaptador libsql serializa as transações num processo. Mas o código lia o status da entrega
e o saldo do lote **fora** da transação e gravava depois. No PostgreSQL previsto para
produção, dois cliques simultâneos poderiam baixar o estoque duas vezes.

**Correção.**

- `entrega-service.ts` (registrar entrega) e `cardapio-service.ts` (marcar Entregue/Planejada/
  Cancelada) ganharam uma **trava otimista** pelo `atualizadoEm`, como primeiro passo da
  transação. Se a entrega mudou desde a leitura, nada é gravado e a pessoa vê "Esta entrega
  acabou de ser alterada por outra pessoa. Confira e tente de novo.". No PostgreSQL essa
  linha também trava a entrega até o fim da transação.
- `estoque-service.ts`: descarte e ajuste de lote leem o saldo e gravam na mesma transação.
- Limite conhecido: duas entregas **de dias diferentes** consumindo o mesmo lote ao mesmo
  tempo ainda dependem do nível de isolamento do PostgreSQL. Ao migrar, use
  `isolationLevel: "Serializable"` nessas transações ou `SELECT ... FOR UPDATE` no lote.

### Arquivos

- Código: `src/lib/origem.ts`, `src/lib/rate-limit.ts`, `src/lib/db-erros.ts` (novo),
  `src/lib/transicao-abortada.ts` (novo), `src/components/ui/Provedores.tsx`,
  `src/components/ui/Segmented.tsx`, `src/app/globals.css`, `src/server/entrega-service.ts`,
  `src/server/cardapio-service.ts`, `src/server/estoque-service.ts`,
  `src/server/usuarios-service.ts`, `src/server/cadastros-service.ts`,
  `src/server/fornecedores-service.ts`.
- Testes: `tests/unit/auth.test.ts`, `tests/unit/transicao-abortada.test.ts` (novo),
  `tests/simulacao/*` (novo: `comum.ts`, `navegador.mts`, `carga.mts`, `corridas.mts`,
  `seguranca.mts`, `celular.mts`, `repro-viewport.mts`, `proxy-reverso.mts`, `README.md`).
- Configuração: `.env.example` (`PROXIES_CONFIAVEIS`), `.gitignore`, `.prettierignore` e
  `eslint.config.mjs` (ignoram `.next-sim` e os resultados), `tsconfig.json` (o `next build`
  acrescentou `.next-sim`, mesmo padrão do `.next-e2e`), `PROGRESSO.md`.
- Nada foi commitado.

## O que passou sem precisar de mudança

Acesso sem login a 10 rotas e 3 APIs, as 34 Server Actions chamadas direto sem sessão,
CSRF com Origin estranho ou ausente, operador tentando 16 ações de admin, cookie `__Host-`
com Secure/HttpOnly/SameSite/8 h, logout invalidando o token, tokens forjados, sessão nova a
cada login, 330 entradas malformadas (SQL injection, prototype pollution, números absurdos,
textos de 200 mil caracteres, listas de 5 mil itens) sem nenhum erro 500, XSS armazenado
exibido como texto, CSP com nonce, HSTS, tempo de resposta que não revela e-mails cadastrados,
avaliação do mesmo prontuário enviada 8 vezes ao mesmo tempo (1 gravada), aluno apressado
(menos de 3 s) barrado, prontuário inválido recusado.

## Pontos que dependem de decisão sua (não alterei)

1. **Bloqueio da conta por terceiros na mesma rede (S24).** Como toda a escola sai pelo mesmo
   IP, um aluno que erra a senha do coordenador 5 vezes bloqueia o coordenador por 15 min. Isso
   aconteceu na simulação: o agente "curioso" travou o login dos admins. É a troca clássica do
   limite por e-mail + IP. A mitigação recomendada pela OWASP é o "cookie de dispositivo": o
   aparelho que já entrou antes tem contagem própria. Isso cria um cookie novo, o que exige
   atualizar a tabela de cookies (LGPD).
2. **Limite de 30 avaliações por minuto por IP.** Com o Wi-Fi da escola, uma turma de 40 que
   avalia no mesmo minuto terá cerca de 10 alunos recebendo "Muitos envios seguidos". O limite
   foi pedido na v3. Sugestão: 120 por minuto, já que o prontuário é a trava por aluno.
3. **Banner de cookies cobre o botão "Entrar" no celular** (390×844) até a pessoa escolher uma
   opção.
4. **Desempenho.** Uma pessoa sozinha abre qualquer tela em 10 a 70 ms. Com 40 pessoas clicando
   a cada 0,3 s (muito acima do uso real), cada tela leva cerca de 1,3 s, porque o SQLite e o
   Node atendem em fila (cerca de 28 req/s nesta máquina). Para a escola basta. Em produção,
   PostgreSQL com pool de conexões.
5. **`npm audit`**: 3 alertas "altos", todos do mesmo ReDoS na biblioteca `effect`, usada só
   pela CLI do Prisma (`@prisma/config`) para ler a configuração. Isso não fica exposto a
   usuários. A correção automática rebaixaria o Prisma para a versão 6 (quebra o projeto).
   Acompanhar a atualização do Prisma 7.
6. **Relatório PDF sem limite de período.** Pedir 1.100 anos levou 0,9 s com os dados atuais.
   Com anos de dados pode pesar. Sugestão: limitar a 1 ano.
7. **Next.js 16.4.5** já está corrigido para a falha crítica de execução remota de 2025
   (CVE-2025-66478).

## Comparação com sistemas parecidos

Pesquisados: LINQ Nutrition (ex-TITAN), Health-e Pro, PrimeroEdge/SchoolCafé, MealViewer
(EUA); e-PNAE, PLAN PNAE, SIGPC/BB Gestão Ágil, BB Alimentação Escolar (FNDE/Banco do
Brasil); SISAN (PBH); Nham (IPTI/SE).

**O projeto já está acima da média em:** regras de cardápio validadas no cliente e no
servidor, estoque com lote, validade, FEFO e projeção de ruptura, avaliação dos alunos com
proteção de dados (HMAC + AES-GCM) e trilha de auditoria.

**O que eles têm e falta aqui, por prioridade:**

1. **Alergias e restrições alimentares por aluno** (celíaco, diabetes, alergias), com alerta
   no cardápio. A Res. CD/FNDE 06/2020, art. 17 §1º, exige o cardápio adaptado. Laudo é dado
   sensível (LGPD art. 11).
2. **Aprovação do cardápio pela nutricionista responsável técnica (RT).** O art. 17 diz que o
   cardápio é elaborado pela RT. O "Gerar mês" deveria gerar um rascunho até a RT aprovar.
3. **Conferir a regra do cardápio com a norma.** O art. 18 §6º IV limita "biscoito, bolacha,
   pão ou bolo" a **2 vezes por semana** em período parcial. Hoje são biscoito ter/qui **e**
   pão seg/qua/sex. A RT precisa validar.
4. **Teste de aceitabilidade no formato do FNDE** (art. 20: escala hedônica ou resto-ingestão,
   planejado pela RT). A avaliação por QR code é uma boa base.
5. **Registro de sobras e desperdício** e contagem previsto/preparado/servido (BB Alimentação
   Escolar, Health-e Pro).
6. **Indicadores de compra:** percentual da agricultura familiar e proporção in natura/
   processados. Atenção: segundo um quadro do IFRS (fonte secundária, conferir no DOU), a
   **Res. CD/FNDE 04/2026** sobe o mínimo de 30% para 45% e cria um capítulo próprio para os
   Institutos Federais.
7. **Cardápio público** para pais e alunos, com alergênicos (MealViewer, SchoolCafé), e
   **exportação CSV** para o CAE e auditorias.
8. **Uso offline na cantina** (PWA), como o LINQ faz.
9. **Backup automático com teste de restauração** e prazo de retenção dos dados dos alunos.

Fontes principais: Res. CD/FNDE 06/2020 (texto integral), quadro comparativo da Res. 04/2026
(IFRS), LGPD art. 14 e Enunciado ANPD 1/2023, OWASP Top 10:2025 e ASVS 5.0, páginas dos
fabricantes citados.

## Como repetir

Ver `tests/simulacao/README.md`. Resultados em JSON ficam em `tests/simulacao/resultados/`
(`*-antes.json` e `*-depois.json` desta rodada).
