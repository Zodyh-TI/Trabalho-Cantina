# Progresso

Fase atual: 4 — Design system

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
