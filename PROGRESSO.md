# Progresso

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

## Melhorias de 10/11/2026

- Animações revisadas: fundo não anima mais o desfoque entre rotas (causava travamento); removido o contorno "shell" esticado do login; indicadores de aba com mola mais longa e otimistas.
- Tela de carregamento curta após o login (card sai, barra de progresso, painel pré-carregado, conteúdo sobe).
- Vidro Liquid Glass (equivalente web do `expo-glass-effect`) em barras e botões; `GlassView` com a mesma API.
- Transição "Fluxo" de 2s entre abas via View Transitions, com direção pela posição da aba. Navegadores sem View Transitions trocam sem animação.
- Segurança: `/dev` exige login; 404 personalizada; contagem regressiva no bloqueio de login; limite por IP (20 falhas em 15 min); teste que impede segredo no código de cliente; sem source maps públicos.

## Checklist final

Verificado em 06/11/2026. Números: 92 testes unitários, 19 testes ponta a ponta.

### Regras de negócio

- [x] Segunda, quarta e sexta aceitam apenas Lanche + Bebida; terça e quinta apenas Biscoito + Bebida (unitário e serviço).
- [x] Nenhum lanche se repete na mesma semana, inclusive com feriado (unitário, serviço e E2E).
- [x] Vitamina e Achocolatado nunca em dia de Lanche, nem por chamada direta ao serviço (`tests/unit/servicos.test.ts`).
- [x] Dia não letivo não aceita entrega; marcar feriado remove a entrega planejada (serviço e E2E).
- [x] "Gerar semana" sempre produz semana válida (2.000 gerações nos testes, com e sem feriados).

### Segurança

- [x] Login `luiscae@ifsp.edu.br` / senha do `.env` funciona em desenvolvimento (E2E).
- [~] Nenhuma senha ou chave em texto puro no repositório. Busca manual sem achados; gitleaks não está instalado nesta máquina e roda apenas no CI.
- [x] Senhas em Argon2id com parâmetros OWASP (m=19456, t=2, p=1), conferido no hash gravado.
- [x] Cookie de sessão com HttpOnly, Secure, SameSite=Lax e prefixo `__Host-` em produção (verificado no build de produção).
- [x] Bloqueio após 5 tentativas erradas; mensagem genérica.
- [x] Cabeçalhos presentes; CSP sem `unsafe-inline` em scripts (`curl -sI` no build de produção).

### Cookies e LGPD

- [x] Banner com Aceitar, Recusar e Personalizar de mesmo peso (E2E compara os estilos).
- [x] Nenhum cookie opcional antes do consentimento (E2E).
- [x] Página `/cookies` e link para revogar a escolha (rodapé, Configurações, política).

### Design e animação

- [x] Layout segue o vídeo de referência: fundo fotográfico, vidro fosco, pílula superior, dock lateral.
- [x] Zero emojis, frases de efeito, gradiente roxo ou ícone de brilho (`tests/unit/anti-padroes.test.ts`).
- [x] Botões com hover, press, foco e carregamento.
- [x] Transição do login para o painel sem tela branca.
- [x] Nenhuma animação de interface acima de 300ms, exceto a entrada do login (600ms).
- [x] `prefers-reduced-motion` e `prefers-reduced-transparency` respeitados (E2E para movimento; CSS para transparência).
- [x] Contraste AA (axe sem violações) e navegação por teclado nos componentes (E2E).
- [x] Funciona em 375px, 768px e 1440px (inspeção visual das cinco telas nas três larguras).

### Qualidade

- [x] Lint, typecheck, testes unitários e E2E passando.
- [~] Lighthouse acima de 90. Acessibilidade e Boas práticas: 100 em todas as telas medidas. Desempenho (perfil móvel com CPU 4x mais lenta): login 90 a 95, cardápio 81 a 92, painel 76 a 87, variando entre execuções na mesma build. O LCP observado sem limitação é de 0,6 a 0,8s; o que pesa é a hidratação do React/Next no CPU limitado.
- [x] README completo e `.env.example` documentado.

## Observações

- Next.js 16 renomeou `middleware.ts` para `proxy.ts`. O arquivo é `src/proxy.ts`: valida a sessão no banco a cada requisição, renova o cookie, impõe a troca de senha obrigatória e aplica a CSP com nonce.
- Prisma 7 exige driver adapter; em desenvolvimento usa `@prisma/adapter-libsql` sobre arquivo SQLite. O README descreve a troca para PostgreSQL.
- `prisma migrate reset` pede consentimento explícito do usuário quando executado por um agente de IA. A fase 2 foi validada com `migrate deploy` + seed em banco descartável; `npm run db:reset` continua disponível para uso manual.
- Contraste: branco sobre `--accent` (#2F7BF6) dá 3.97:1 e reprova AA. O botão primário usa `--accent-fill` (#2A6FDD, mesmo tom a 90% de brilho, 4.76:1); `--accent` continua no foco, indicadores e gráfico. A foto de fundo foi escurecida para 50% de brilho para o texto secundário passar AA sobre o vidro no ponto mais claro (4.56:1).
- Desempenho: entradas do login e dos cards do painel são animações CSS (começam no primeiro quadro, sem esperar hidratação); o Motion é carregado com `LazyMotion`; o painel é renderizado no servidor com ilhas de cliente.
- A troca de página anima a entrada (fade + y 8) só em navegações no cliente; na primeira carga o conteúdo já vem visível do servidor. Animação de saída entre rotas não é confiável no App Router e foi omitida.
- E2E usa banco próprio (`prisma/e2e.db`), recriado a cada execução pelo `tests/e2e/global-setup.ts`, que também cria um usuário com troca de senha obrigatória. Feche qualquer `next dev` antes de `npm run test:e2e`.
- `npm audit --omit=dev`: 0 vulnerabilidades. Há 8 moderadas em ferramentas de desenvolvimento (minimatch via ESLint), nenhuma alta.
