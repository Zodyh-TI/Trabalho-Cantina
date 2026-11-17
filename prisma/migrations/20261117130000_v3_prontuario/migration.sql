-- v3 etapa 7: avaliacao com prontuario, uma por aluno por dia.
-- Nao destrutiva: as avaliacoes anonimas antigas ficam com prontuario nulo e continuam
-- validas (o indice unico aceita varios nulos).

-- AlterTable
ALTER TABLE "Ocorrencia" ADD COLUMN "prontuarioHash" TEXT;
ALTER TABLE "Ocorrencia" ADD COLUMN "prontuarioCifrado" TEXT;
ALTER TABLE "Ocorrencia" ADD COLUMN "dataEnvio" TEXT;

-- AlterTable
ALTER TABLE "Configuracao" ADD COLUMN "padraoProntuario" TEXT NOT NULL DEFAULT '^[A-Z]{2}[0-9]{7}$';

-- CreateTable
CREATE TABLE "ProntuarioAutorizado" (
    "hash" TEXT NOT NULL PRIMARY KEY,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "Ocorrencia_prontuarioHash_dataEnvio_key" ON "Ocorrencia"("prontuarioHash", "dataEnvio");
