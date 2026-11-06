# Lanche Escolar

Sistema interno para planejar e registrar a entrega diária de lanche de uma escola: cardápio semanal com regras fixas, calendário letivo, catálogo de itens e painel do dia.

Next.js 16 (App Router) + React 19 + TypeScript strict, Prisma 7 (SQLite em desenvolvimento), Tailwind CSS 4, Motion, Zod, Vitest e Playwright.

## Instalação

Requisitos: Node.js 24 e npm 11.

```bash
npm install                 # também gera o cliente Prisma (postinstall)
cp .env.example .env        # ajuste os valores; gere um AUTH_PEPPER próprio
npx prisma migrate deploy   # cria prisma/dev.db
npm run db:seed             # catálogo, usuário inicial, feriados e duas semanas de exemplo
npm run dev                 # http://localhost:3000
```

Login de desenvolvimento: `luiscae@ifsp.edu.br` com a senha definida em `SEED_ADMIN_PASSWORD` (no exemplo, `1234`, válida apenas em desenvolvimento).

## Variáveis de ambiente

Validadas com Zod em `src/lib/env.ts`; se faltar alguma obrigatória, o app não sobe e diz qual.

| Variável              | Obrigatória | Uso                                                                                                 |
| --------------------- | ----------- | --------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`        | sim         | Banco. Em desenvolvimento, `file:./prisma/dev.db`.                                                  |
| `AUTH_PEPPER`         | recomendada | Segredo aplicado ao Argon2id (mínimo 16 caracteres). Trocar invalida as senhas existentes.          |
| `APP_ORIGIN`          | recomendada | Origem pública, usada na verificação do cabeçalho Origin das mutações.                              |
| `SEED_ADMIN_EMAIL`    | seed        | E-mail do usuário inicial.                                                                          |
| `SEED_ADMIN_NAME`     | seed        | Nome exibido do usuário inicial.                                                                    |
| `SEED_ADMIN_PASSWORD` | seed        | Senha inicial. Em produção o seed exige 8+ caracteres e marca troca obrigatória no primeiro acesso. |

Nenhum segredo usa o prefixo `NEXT_PUBLIC_`. O `.env` não é versionado.

## Scripts

| Comando                       | O que faz                                                                                                                                                  |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                 | Servidor de desenvolvimento.                                                                                                                               |
| `npm run build` / `npm start` | Build e servidor de produção.                                                                                                                              |
| `npm run lint`                | ESLint sem avisos tolerados.                                                                                                                               |
| `npm run typecheck`           | `tsc --noEmit`.                                                                                                                                            |
| `npm test`                    | Testes unitários (Vitest) com banco próprio em `prisma/test.db`.                                                                                           |
| `npm run test:coverage`       | Idem, exigindo 100% de cobertura em `src/domain/menu-rules.ts`.                                                                                            |
| `npm run test:e2e`            | Testes ponta a ponta (Playwright) com banco próprio em `prisma/e2e.db`. Feche outros `next dev` antes. Na primeira vez: `npx playwright install chromium`. |
| `npm run db:seed`             | Executa `prisma/seed.ts`.                                                                                                                                  |
| `npm run db:reset`            | Recria o banco de desenvolvimento e roda o seed (apaga os dados).                                                                                          |
| `npm run format`              | Prettier.                                                                                                                                                  |

## Regras do cardápio

Implementadas em `src/domain/menu-rules.ts` (módulo puro, sem framework). A mesma validação roda no navegador, para feedback imediato, e no servidor, que é a fonte da verdade: nada é gravado se `validarSemana` devolver alguma violação.

- **R1:** todo dia letivo de segunda a sexta tem entrega; dia não letivo não aceita entrega.
- **R2:** segunda, quarta e sexta levam 1 lanche + 1 bebida.
- **R3:** terça e quinta levam 1 biscoito + 1 bebida.
- **R4:** o lanche não se repete na mesma semana ISO.
- **R5:** Vitamina e Achocolatado (`compativelComLanche = false`) nunca no mesmo dia que um lanche.
- **R6:** no máximo uma entrega por data (`UNIQUE` em `Entrega.data`).
- **R7:** feriado em dia de lanche reduz os lanches da semana; nada é remanejado e R4 continua valendo.

Configuráveis em Configurações (só administrador): permitir repetir biscoito e permitir repetir bebida (ambos ligados por padrão). O gerador (`gerarSemana`) sempre produz uma semana válida e evita repetições sempre que possível.

## Segurança

- Senhas em Argon2id (19 MiB, 2 iterações, paralelismo 1) com pepper; e-mail inexistente é conferido contra um hash fictício para não revelar cadastros.
- Sessão opaca de 32 bytes; o banco guarda só o SHA-256. Cookie `__Host-sessao` HttpOnly, Secure, SameSite=Lax, 8 horas, renovado quando falta menos de 1 hora.
- `src/proxy.ts` (o antigo `middleware.ts`, renomeado no Next.js 16) valida a sessão a cada requisição e aplica a CSP com nonce. Toda Server Action revalida sessão e Origin.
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
  app/(app)/...          painel, cardápio, itens, calendário, configurações
  app/cookies            política de cookies (pública)
  app/dev/ui             vitrine de componentes (só em desenvolvimento)
  components/ui          design system (vidro, botões, campos, seletor, modal, avisos)
  components/features    telas e partes de negócio
  domain                 regras, datas, catálogo e feriados (sem framework)
  lib                    autenticação, sessão, cookies, cabeçalhos, motion, env
  server                 consultas, serviços e Server Actions
  proxy.ts               sessão e CSP por requisição
prisma/                  schema, migrações e seed
tests/unit, tests/e2e    Vitest e Playwright
```

## Créditos

Foto de fundo: refeitório, Unsplash (licença Unsplash). Detalhes em `public/bg/CREDITOS.md`.
