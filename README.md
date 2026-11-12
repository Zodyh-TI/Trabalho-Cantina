# Lanche Escolar

Sistema interno para planejar e registrar a entrega diária de lanche de uma escola: cardápio do mês (por semana) com regras fixas, ano letivo de 200 dias, estoque com lotes e validade, ocorrências e avaliação anônima dos alunos, catálogo de itens e painel do dia.

Next.js 16 (App Router) + React 19 + TypeScript strict, Prisma 7 (SQLite em desenvolvimento), Tailwind CSS 4, Motion, Zod, `@react-pdf/renderer`, `sharp`, Vitest e Playwright.

## Instalação

Requisitos: Node.js 24 e npm 11.

```bash
npm install                 # também gera o cliente Prisma (postinstall)
cp .env.example .env        # ajuste os valores; gere um AUTH_PEPPER próprio
npx prisma migrate deploy   # cria prisma/dev.db
npm run db:seed             # catálogo, usuário inicial, feriados, ano letivo e um mês de histórico
npm run dev                 # http://localhost:3000
```

Login de desenvolvimento: `luiscae@ifsp.edu.br` (administrador) com a senha definida em `SEED_ADMIN_PASSWORD` (no exemplo, `1234`, válida apenas em desenvolvimento).

O seed de desenvolvimento cria: custos de referência dos 16 itens, ano letivo de 200 dias (fevereiro a dezembro, recesso em julho), 7 semanas de cardápio (5 já entregues), dois recebimentos com lotes de validades variadas e a baixa FEFO das entregas, 3 ocorrências da equipe e 25 avaliações. Pode ser rodado de novo sem duplicar.

## Variáveis de ambiente

Validadas com Zod em `src/lib/env.ts`; se faltar alguma obrigatória, o app não sobe e diz qual.

| Variável              | Obrigatória | Uso                                                                                                                                                       |
| --------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`        | sim         | Banco. Em desenvolvimento, `file:./prisma/dev.db`.                                                                                                        |
| `AUTH_PEPPER`         | recomendada | Segredo aplicado ao Argon2id (mínimo 16 caracteres). Trocar invalida as senhas existentes. Também assina o formulário da avaliação e o hash diário do IP. |
| `APP_ORIGIN`          | recomendada | Origem pública, usada na verificação do cabeçalho Origin das mutações.                                                                                    |
| `SEED_ADMIN_EMAIL`    | seed        | E-mail do usuário inicial.                                                                                                                                |
| `SEED_ADMIN_NAME`     | seed        | Nome exibido do usuário inicial.                                                                                                                          |
| `SEED_ADMIN_PASSWORD` | seed        | Senha inicial. Em produção o seed exige 8+ caracteres e marca troca obrigatória no primeiro acesso.                                                       |

Nenhum segredo usa o prefixo `NEXT_PUBLIC_`. O `.env` não é versionado.

## Scripts

| Comando                       | O que faz                                                                                                                                                                                |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                 | Servidor de desenvolvimento.                                                                                                                                                             |
| `npm run build` / `npm start` | Build e servidor de produção.                                                                                                                                                            |
| `npm run lint`                | ESLint sem avisos tolerados.                                                                                                                                                             |
| `npm run typecheck`           | `tsc --noEmit`.                                                                                                                                                                          |
| `npm test`                    | Testes unitários (Vitest) com banco próprio em `prisma/test.db`.                                                                                                                         |
| `npm run test:coverage`       | Idem, exigindo 100% de cobertura em `menu-rules`, `stock-projection`, `ano-letivo`, `cardapio-mes` e `estoque` (`src/domain`).                                                           |
| `npm run test:e2e`            | Testes ponta a ponta (Playwright) com banco próprio em `prisma/e2e.db` e build em `.next-e2e` (roda mesmo com um `next dev` aberto). Na primeira vez: `npx playwright install chromium`. |
| `npm run db:seed`             | Executa `prisma/seed.ts`.                                                                                                                                                                |
| `npm run db:reset`            | Recria o banco de desenvolvimento e roda o seed (apaga os dados).                                                                                                                        |
| `npm run format`              | Prettier.                                                                                                                                                                                |

## Regras do cardápio

Implementadas em `src/domain/menu-rules.ts` (módulo puro, sem framework). A mesma validação roda no navegador, para feedback imediato, e no servidor, que é a fonte da verdade: nada é gravado se `validarSemana` devolver alguma violação.

- **R1:** todo dia letivo de segunda a sexta tem entrega; dia não letivo não aceita entrega.
- **R2:** segunda, quarta e sexta levam 1 lanche + 1 bebida.
- **R3:** terça e quinta levam 1 biscoito + 1 bebida.
- **R4:** o lanche não se repete na mesma semana ISO.
- **R5:** bebida com `compativelComLanche = false` (Vitamina, Achocolatado ou qualquer bebida nova cadastrada assim) nunca no mesmo dia que um lanche.
- **R6:** no máximo uma entrega por data (`UNIQUE` em `Entrega.data`).
- **R7:** feriado em dia de lanche reduz os lanches da semana; nada é remanejado e R4 continua valendo.

Configuráveis em Configurações (só administrador): permitir repetir biscoito e permitir repetir bebida (ambos ligados por padrão). O gerador (`gerarSemana`) sempre produz uma semana válida e evita repetições sempre que possível; com menos de 3 lanches ativos, a interface avisa e o gerador para sem tentar de novo.

**Sábado de reposição:** o admin marca um sábado como letivo, com lanche ou biscoito. Ele entra na semana ISO dele (um sábado com lanche entra na R4).

**Cardápio mensal** (`src/domain/cardapio-mes.ts`): a Semana 1 é a primeira semana (segunda a domingo) com dia letivo do mês. Dias do mês vizinho aparecem só leitura e contam na R4. "Gerar mês" varia os lanches entre semanas; "Salvar mês" grava tudo numa transação, só se todas as semanas forem válidas.

## Ano letivo

Definido em Configurações (início, fim e meta, padrão 200). Dia letivo é segunda a sexta dentro do ano, fora de feriados e recessos, mais os sábados de reposição; o calendário é a fonte da verdade. Painel e Calendário mostram "N de 200 dias letivos cumpridos · M restantes" e avisam quando o ano planejado fica abaixo da meta (por exemplo, depois de um feriado não previsto).

## Estoque

- Entrada só por recebimento: cada linha vira um lote com quantidade, validade e custo.
- Ao marcar uma entrega como "Entregue", o item principal e a bebida saem do estoque em ordem FEFO (vence primeiro, sai primeiro); lote vencido nunca é usado. Desmarcar estorna nos mesmos lotes. O saldo nunca fica negativo: sem estoque, a entrega não é marcada e o sistema oferece "Registrar recebimento" ou (admin) "Ajustar estoque". Item que nunca teve recebimento ainda não é controlado.
- Toda movimentação é um registro imutável; o saldo é sempre a soma delas.
- Projeção de ruptura (`src/domain/stock-projection.ts`): consumo médio dos últimos 40 dias letivos (ou estimativa pelo cardápio quando há pouco histórico), simulação dia a dia pelos dias letivos, ruptura, data limite do pedido (30 dias antes) e sugestão de pedido (60 dias letivos). Prazos configuráveis.
- Avisos de reposição, de validade (30 e 7 dias), de vencidos e de perda prevista, no Estoque, no sino da barra e no Painel.

## Ocorrências e avaliação dos alunos

- A equipe registra ocorrências (qualidade, quantidade, atraso, reação alérgica, embalagem) com até 3 fotos. As fotos são validadas pelo conteúdo, perdem o EXIF, ganham miniatura e ficam em `armazenamento/` (fora de `public`), servidas só para quem está logado.
- `/avaliacao` é pública e anônima, pensada para o celular (QR code no refeitório, baixado em Configurações). Não pede nenhum dado pessoal; o IP só existe como hash com sal diário (para o limite de 3 envios por dia) e é apagado após 30 dias. Honeypot, tempo mínimo de 3 s com token assinado, Origin e o cookie estritamente necessário `avaliacao_enviada`.
- Avaliações e ocorrências ficam juntas na aba Ocorrências; o admin pode ocultar avaliações ofensivas (com motivo, fica na auditoria).
- "Gerar relatório PDF" (`/api/relatorios/avaliacoes`): resumo, notas por item, pontos mais citados, ocorrências e comentários do período, em A4 com a fonte Inter.

## Usuários e permissões

Admin faz tudo. Operador registra entregas, recebimentos e ocorrências, planeja o cardápio e muda o próprio perfil, senha e tema; não acessa Usuários, ano letivo, configurações gerais, itens, calendário, estorno de recebimento nem ajuste de estoque. O que é só de admin some da interface e é recusado no servidor. Novos usuários recebem senha temporária de 12 caracteres (mostrada uma vez) e trocam no primeiro acesso; desativar encerra todas as sessões.

## Visual

- **Liquid Glass** (`src/components/ui/LiquidGlass.tsx`): centro limpo e refração real nas bordas por filtro SVG com mapa de deslocamento calculado por física (`src/lib/liquid-glass/displacement.ts`), reflexo especular, brilho que segue o ponteiro e elástico no press. A refração funciona no Chromium; Safari e Firefox recebem o mesmo material sem refração. `/dev/ui` compara o vidro antigo, o novo e o fallback.
- **Temas** Claro, Escuro e Sistema: tokens em `src/styles/tokens.css` com `light-dark()`; a escolha fica em `Usuario.tema` e o HTML já chega com o tema certo.

## Segurança

- Senhas em Argon2id (19 MiB, 2 iterações, paralelismo 1) com pepper; e-mail inexistente é conferido contra um hash fictício para não revelar cadastros.
- Sessão opaca de 32 bytes; o banco guarda só o SHA-256. Cookie `__Host-sessao` HttpOnly, Secure, SameSite=Lax, 8 horas, renovado quando falta menos de 1 hora.
- `src/proxy.ts` (o antigo `middleware.ts`, renomeado no Next.js 16) valida a sessão a cada requisição e aplica a CSP com nonce. Rotas públicas: `/login`, `/cookies` e `/avaliacao`. Toda Server Action revalida sessão, papel e Origin (o envio público da avaliação tem Origin e anti-abuso próprios).
- Bloqueio após 5 falhas por e-mail + IP em 15 minutos.
- Cabeçalhos: CSP sem `unsafe-inline` em scripts, HSTS em produção, nosniff, Referrer-Policy, X-Frame-Options e Permissions-Policy.
- Auditoria somente de inserção (trigger no banco) para login, logout, falhas e alterações.
- gitleaks no pre-commit (quando instalado) e no CI.

## Cookies e LGPD

Banner com Aceitar todos, Recusar opcionais e Personalizar de mesmo peso; nenhum cookie opcional antes da escolha. Utilitário único em `src/lib/cookies.ts`. Política em `/cookies`; preferências reabríveis pelo rodapé, por Configurações e pela própria política.

## Produção com PostgreSQL

1. Em `prisma/schema.prisma`, troque `provider = "sqlite"` por `"postgresql"` e gere uma nova migração.
2. Instale `@prisma/adapter-pg` e troque o adapter em `src/lib/db.ts` e `prisma/seed.ts`.
3. Defina `NODE_ENV=production`, `DATABASE_URL`, `AUTH_PEPPER` e `APP_ORIGIN` (HTTPS). Rode o seed com uma senha forte; o usuário recebe troca obrigatória no primeiro acesso.

## Estrutura

```
src/
  app/(auth)/login       tela de login
  app/(app)/...          painel, cardápio, itens, estoque, ocorrências, calendário, configurações
  app/(publico)/avaliacao avaliação anônima dos alunos (pública)
  app/api                relatório PDF, fotos das ocorrências e QR code
  app/cookies            política de cookies (pública)
  app/dev/ui             vitrine de componentes (só em desenvolvimento)
  components/ui          design system (vidro, botões, campos, seletor, modal, avisos)
  components/features    telas e partes de negócio
  domain                 regras, cardápio mensal, ano letivo, estoque, projeção e ocorrências (sem framework)
  lib                    autenticação, sessão, cookies, cabeçalhos, motion, env
  server                 consultas, serviços e Server Actions
  proxy.ts               sessão e CSP por requisição
prisma/                  schema, migrações e seed
armazenamento/           fotos das ocorrências (não versionado)
tests/unit, tests/e2e    Vitest e Playwright
```

## Créditos

Foto de fundo: refeitório, Unsplash (licença Unsplash). Detalhes em `public/bg/CREDITOS.md`.
