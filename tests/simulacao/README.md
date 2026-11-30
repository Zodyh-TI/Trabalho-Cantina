# Simulação de uso e ataques

Scripts que sobem muitos usuários ao mesmo tempo contra um servidor de produção isolado
(banco `prisma/sim.db`, build em `.next-sim`). Nunca tocam o `prisma/dev.db`.

## Preparar (uma vez por rodada)

```bash
# banco limpo da simulação
export DATABASE_URL="file:./prisma/sim.db"
rm -f prisma/sim.db*
npx prisma migrate deploy && npx tsx prisma/seed.ts && npx tsx tests/e2e/criar-usuario-troca.ts

# build e servidor de produção (porta 3200)
NEXT_DIST_DIR=.next-sim APP_ORIGIN=http://localhost:3200 npx next build
NODE_ENV=production NEXT_DIST_DIR=.next-sim DATABASE_URL=file:./prisma/sim.db \
  APP_ORIGIN=http://localhost:3200 npx next start -p 3200

# (outro terminal) proxy reverso na frente, como em produção (porta 3201)
npx tsx tests/simulacao/proxy-reverso.mts
```

## Rodar

| Script                                                                            | O que faz                                                                                                                                                                                                                                            |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx tsx tests/simulacao/navegador.mts`                                           | 8 pessoas da equipe (computador e celular) e 24 alunos em navegadores reais por 150 s: navegam, clicam ao acaso, clique duplo, voltar/recarregar, digitam bobagem, geram cardápio, registram entrega; alunos avaliam. Coleta erros de console e 5xx. |
| `npx tsx tests/simulacao/carga.mts`                                               | 40 logins simultâneos, 40 usuários navegando e salvando por 45 s, 60 alunos abrindo a avaliação. Latência p50/p95 e erros.                                                                                                                           |
| `npx tsx tests/simulacao/corridas.mts`                                            | Mesma ação em várias abas no mesmo instante (registrar entrega, descartar lote, avaliação, cadastro duplicado) e confere o banco.                                                                                                                    |
| `npx tsx tests/simulacao/seguranca.mts`                                           | 24 ataques: acesso sem login, CSRF, escalada de papel, força bruta, segredos no código do navegador, arquivos sensíveis, cabeçalhos, sessão, injeção, XSS.                                                                                           |
| `SIM_URL=http://localhost:3201 SIM_SO_IP=1 npx tsx tests/simulacao/seguranca.mts` | Só os testes que dependem do IP, atrás do proxy reverso.                                                                                                                                                                                             |
| `npx tsx tests/simulacao/celular.mts`                                             | Nenhuma tela mais larga que um celular de 390 px (com comentário de aluno gigante gravado de propósito).                                                                                                                                             |
| `npx tsx tests/simulacao/repro-viewport.mts`                                      | Troca de aba no celular mudando o tamanho da tela no meio: console tem que ficar limpo.                                                                                                                                                              |

Variáveis: `SIM_URL`, `SIM_SEGUNDOS`, `SIM_USUARIOS`, `SIM_EQUIPE`, `SIM_ALUNOS`, `SIM_RODADA`
(sufixo do arquivo em `tests/simulacao/resultados/`, ignorado pelo git).

Os testes de força bruta bloqueiam contas e IPs por 15 minutos: recrie o `sim.db` antes de
repetir uma rodada completa.
