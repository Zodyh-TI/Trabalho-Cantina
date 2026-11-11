-- AlterTable
ALTER TABLE "Entrega" ADD COLUMN "quantidade" INTEGER;

-- CreateTable
CREATE TABLE "AnoLetivo" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ano" INTEGER NOT NULL,
    "inicio" TEXT NOT NULL,
    "fim" TEXT NOT NULL,
    "metaDias" INTEGER NOT NULL DEFAULT 200,
    "ativo" BOOLEAN NOT NULL DEFAULT false
);

-- CreateTable
CREATE TABLE "Recebimento" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "data" TEXT NOT NULL,
    "fornecedorId" TEXT,
    "documento" TEXT,
    "observacao" TEXT,
    "criadoPorId" TEXT NOT NULL,
    "estornado" BOOLEAN NOT NULL DEFAULT false,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Recebimento_fornecedorId_fkey" FOREIGN KEY ("fornecedorId") REFERENCES "Fornecedor" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Recebimento_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "Usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Lote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "itemId" TEXT NOT NULL,
    "recebimentoId" TEXT NOT NULL,
    "codigoLote" TEXT,
    "validade" TEXT NOT NULL,
    "quantidadeRecebida" INTEGER NOT NULL,
    "custoUnitarioCentavos" INTEGER NOT NULL,
    CONSTRAINT "Lote_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Lote_recebimentoId_fkey" FOREIGN KEY ("recebimentoId") REFERENCES "Recebimento" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MovimentacaoEstoque" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "loteId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "quantidade" INTEGER NOT NULL,
    "data" TEXT NOT NULL,
    "entregaId" TEXT,
    "ocorrenciaId" TEXT,
    "motivo" TEXT,
    "usuarioId" TEXT NOT NULL,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MovimentacaoEstoque_loteId_fkey" FOREIGN KEY ("loteId") REFERENCES "Lote" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "MovimentacaoEstoque_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "MovimentacaoEstoque_entregaId_fkey" FOREIGN KEY ("entregaId") REFERENCES "Entrega" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "MovimentacaoEstoque_ocorrenciaId_fkey" FOREIGN KEY ("ocorrenciaId") REFERENCES "Ocorrencia" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "MovimentacaoEstoque_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AlertaEstoque" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "itemId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "dataRuptura" TEXT,
    "dataLimitePedido" TEXT,
    "quantidadeSugerida" INTEGER,
    "solicitadoEm" DATETIME,
    "solicitadoPor" TEXT,
    "resolvidoEm" DATETIME,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AlertaEstoque_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Ocorrencia" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "origem" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "entregaId" TEXT,
    "itemId" TEXT,
    "loteId" TEXT,
    "tipo" TEXT,
    "gravidade" TEXT,
    "nota" INTEGER,
    "aspectos" TEXT,
    "texto" TEXT NOT NULL DEFAULT '',
    "quantidadeAfetada" INTEGER,
    "turma" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ABERTA',
    "solucao" TEXT,
    "oculta" BOOLEAN NOT NULL DEFAULT false,
    "motivoOcultacao" TEXT,
    "criadoPorId" TEXT,
    "ipHash" TEXT,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Ocorrencia_entregaId_fkey" FOREIGN KEY ("entregaId") REFERENCES "Entrega" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Ocorrencia_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Ocorrencia_loteId_fkey" FOREIGN KEY ("loteId") REFERENCES "Lote" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Ocorrencia_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "Usuario" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AnexoOcorrencia" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ocorrenciaId" TEXT NOT NULL,
    "caminho" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "tamanho" INTEGER NOT NULL,
    "miniatura" TEXT NOT NULL,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AnexoOcorrencia_ocorrenciaId_fkey" FOREIGN KEY ("ocorrenciaId") REFERENCES "Ocorrencia" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Configuracao" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "permitirRepetirBiscoito" BOOLEAN NOT NULL DEFAULT true,
    "permitirRepetirBebida" BOOLEAN NOT NULL DEFAULT true,
    "nomeEscola" TEXT NOT NULL DEFAULT 'Escola',
    "alunosAtendidosPorDia" INTEGER NOT NULL DEFAULT 300,
    "diasAvisoValidade" INTEGER NOT NULL DEFAULT 30,
    "diasAvisoCritico" INTEGER NOT NULL DEFAULT 7,
    "antecedenciaPedidoDias" INTEGER NOT NULL DEFAULT 30,
    "janelaMediaDiasLetivos" INTEGER NOT NULL DEFAULT 40,
    "coberturaSugestaoDiasLetivos" INTEGER NOT NULL DEFAULT 60,
    "turmas" TEXT NOT NULL DEFAULT '[]'
);
INSERT INTO "new_Configuracao" ("id", "permitirRepetirBebida", "permitirRepetirBiscoito") SELECT "id", "permitirRepetirBebida", "permitirRepetirBiscoito" FROM "Configuracao";
DROP TABLE "Configuracao";
ALTER TABLE "new_Configuracao" RENAME TO "Configuracao";
CREATE TABLE "new_DiaLetivo" (
    "data" TEXT NOT NULL PRIMARY KEY,
    "letivo" BOOLEAN NOT NULL,
    "tipo" TEXT NOT NULL DEFAULT 'LETIVO',
    "motivo" TEXT,
    "observacao" TEXT,
    "tipoEntregaReposicao" TEXT
);
INSERT INTO "new_DiaLetivo" ("data", "letivo", "observacao") SELECT "data", "letivo", "observacao" FROM "DiaLetivo";
DROP TABLE "DiaLetivo";
ALTER TABLE "new_DiaLetivo" RENAME TO "DiaLetivo";
CREATE TABLE "new_Item" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "compativelComLanche" BOOLEAN NOT NULL DEFAULT true,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "unidade" TEXT NOT NULL DEFAULT 'UNIDADE',
    "custoReferenciaCentavos" INTEGER NOT NULL DEFAULT 0
);
INSERT INTO "new_Item" ("ativo", "categoria", "compativelComLanche", "id", "nome") SELECT "ativo", "categoria", "compativelComLanche", "id", "nome" FROM "Item";
DROP TABLE "Item";
ALTER TABLE "new_Item" RENAME TO "Item";
CREATE UNIQUE INDEX "Item_nome_key" ON "Item"("nome");
CREATE TABLE "new_Usuario" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "senhaHash" TEXT NOT NULL,
    "papel" TEXT NOT NULL DEFAULT 'OPERADOR',
    "deveTrocarSenha" BOOLEAN NOT NULL DEFAULT false,
    "tema" TEXT NOT NULL DEFAULT 'SISTEMA',
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "ultimoAcessoEm" DATETIME,
    "criadoEm" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_Usuario" ("criadoEm", "deveTrocarSenha", "email", "id", "nome", "papel", "senhaHash") SELECT "criadoEm", "deveTrocarSenha", "email", "id", "nome", "papel", "senhaHash" FROM "Usuario";
DROP TABLE "Usuario";
ALTER TABLE "new_Usuario" RENAME TO "Usuario";
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "AnoLetivo_ano_key" ON "AnoLetivo"("ano");

-- CreateIndex
CREATE INDEX "AnoLetivo_ativo_idx" ON "AnoLetivo"("ativo");

-- CreateIndex
CREATE INDEX "Recebimento_data_idx" ON "Recebimento"("data");

-- CreateIndex
CREATE INDEX "Lote_itemId_validade_idx" ON "Lote"("itemId", "validade");

-- CreateIndex
CREATE INDEX "MovimentacaoEstoque_itemId_data_idx" ON "MovimentacaoEstoque"("itemId", "data");

-- CreateIndex
CREATE INDEX "MovimentacaoEstoque_loteId_idx" ON "MovimentacaoEstoque"("loteId");

-- CreateIndex
CREATE INDEX "MovimentacaoEstoque_entregaId_idx" ON "MovimentacaoEstoque"("entregaId");

-- CreateIndex
CREATE INDEX "MovimentacaoEstoque_data_idx" ON "MovimentacaoEstoque"("data");

-- CreateIndex
CREATE INDEX "AlertaEstoque_itemId_tipo_resolvidoEm_idx" ON "AlertaEstoque"("itemId", "tipo", "resolvidoEm");

-- CreateIndex
CREATE INDEX "Ocorrencia_data_idx" ON "Ocorrencia"("data");

-- CreateIndex
CREATE INDEX "Ocorrencia_origem_idx" ON "Ocorrencia"("origem");

-- CreateIndex
CREATE INDEX "Ocorrencia_itemId_idx" ON "Ocorrencia"("itemId");

-- CreateIndex
CREATE INDEX "Ocorrencia_ipHash_criadoEm_idx" ON "Ocorrencia"("ipHash", "criadoEm");

-- CreateIndex
CREATE INDEX "AnexoOcorrencia_ocorrenciaId_idx" ON "AnexoOcorrencia"("ocorrenciaId");


-- Dados ------------------------------------------------------------------------
-- Dias nao letivos ja cadastrados eram feriados previstos.
UPDATE "DiaLetivo" SET "tipo" = 'FERIADO' WHERE "letivo" = false;

-- O usuario atual passa a ser administrador.
UPDATE "Usuario" SET "papel" = 'ADMIN' WHERE "email" = 'luiscae@ifsp.edu.br';

-- Garante a linha unica de configuracao com os novos padroes.
INSERT OR IGNORE INTO "Configuracao" ("id") VALUES (1);
