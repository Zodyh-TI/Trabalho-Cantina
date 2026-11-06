# Progresso

Fase atual: 10 — Revisão final e documentação

| Fase | Descrição                    | Estado    |
| ---- | ---------------------------- | --------- |
| 0    | Projeto base                 | concluída |
| 1    | Regras de negócio            | pendente  |
| 2    | Banco e seed                 | pendente  |
| 3    | Autenticação e sessão        | pendente  |
| 4    | Design system                | pendente  |
| 5    | Shell e login                | pendente  |
| 6    | Telas de negócio             | pendente  |
| 7    | Animações                    | pendente  |
| 8    | Cookies e LGPD               | pendente  |
| 9    | Endurecimento                | pendente  |
| 10   | Revisão final e documentação | pendente  |

## Observações

- gitleaks não está instalado nesta máquina; o hook de pre-commit avisa e segue. No CI roda via `gitleaks-action`.
- `prisma migrate reset` pede consentimento explícito do usuário quando executado por um agente de IA. Para validar a fase 2 foi usado `migrate deploy` + seed em um banco descartável (`prisma/verificacao.db`), com o mesmo efeito de um reset limpo. O script `npm run db:reset` continua disponível para uso manual.
- Next.js 16 renomeou `middleware.ts` para `proxy.ts`. O arquivo é `src/proxy.ts` e valida a sessão no banco a cada requisição, renovando o cookie quando falta menos de 1 hora.
- Contraste: o branco sobre `--accent` (#2F7BF6) dá 3.97:1 e reprova AA. O botão primário usa `--accent-fill` (#2A6FDD, mesmo tom a 90% de brilho, 4.76:1); `--accent` continua no foco, barra ativa e gráfico. A foto de fundo foi escurecida para 50% de brilho para o texto secundário passar AA sobre o vidro no ponto mais claro (4.56:1).
- E2E local: `E2E_PORT=3005 npx playwright test` reaproveita um `next dev` já aberto nessa porta.
- E2E usa banco próprio (`prisma/e2e.db`), recriado e populado pelo `tests/e2e/global-setup.ts` a cada execução. Feche qualquer `next dev` aberto antes de rodar `npm run test:e2e`.
- Movimento reduzido: `MotionConfig reducedMotion="user"` desliga transform e layout; `useMovimento()` limita os fades a 150ms sem atraso. Coberto por E2E com `reducedMotion: "reduce"`.
- A troca de página usa animação de entrada (fade + y 8) no `main` com `key` por rota. Animação de saída entre rotas não é confiável no App Router e foi omitida.
- Fase 9 verificada em build de produção (`next build` + `next start`): `curl -sI` mostra CSP com nonce (sem `unsafe-inline` em scripts), HSTS, nosniff, Referrer-Policy, X-Frame-Options e Permissions-Policy; cookie `__Host-sessao` HttpOnly, Secure, SameSite=Lax; nenhuma violação de CSP no console. `npm audit --omit=dev`: 0 vulnerabilidades (8 moderadas só em ferramenta de desenvolvimento, nenhuma alta).
- gitleaks não pôde rodar localmente (binário não instalado). Substituído por busca manual de padrões de segredo no histórico, sem achados; o CI roda o gitleaks oficial.
