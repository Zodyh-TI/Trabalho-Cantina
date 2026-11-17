-- v3 etapa 4: quantidade realmente entregue (item principal e bebida).
-- Nao destrutiva: so adiciona colunas e preenche as entregas ja feitas com a quantidade
-- que existia (a planejada ou, sem ela, o padrao da configuracao, que era o valor baixado).

-- AlterTable
ALTER TABLE "Entrega" ADD COLUMN "quantidadePrincipal" INTEGER;
ALTER TABLE "Entrega" ADD COLUMN "quantidadeBebida" INTEGER;

UPDATE "Entrega"
SET "quantidadePrincipal" = COALESCE(
      "quantidade",
      (SELECT "alunosAtendidosPorDia" FROM "Configuracao" WHERE "id" = 1),
      300
    ),
    "quantidadeBebida" = COALESCE(
      "quantidade",
      (SELECT "alunosAtendidosPorDia" FROM "Configuracao" WHERE "id" = 1),
      300
    )
WHERE "status" = 'ENTREGUE';
