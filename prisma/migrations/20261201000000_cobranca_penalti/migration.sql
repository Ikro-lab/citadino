-- CreateTable
CREATE TABLE "CobrancaPenalti" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tenantId" TEXT NOT NULL,
    "partidaId" TEXT NOT NULL,
    "timeId" TEXT NOT NULL,
    "atletaId" TEXT,
    "ordem" INTEGER NOT NULL,
    "convertido" BOOLEAN NOT NULL,
    "videoUrl" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CobrancaPenalti_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CobrancaPenalti_partidaId_fkey" FOREIGN KEY ("partidaId") REFERENCES "Partida" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CobrancaPenalti_timeId_fkey" FOREIGN KEY ("timeId") REFERENCES "Time" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CobrancaPenalti_atletaId_fkey" FOREIGN KEY ("atletaId") REFERENCES "Atleta" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "CobrancaPenalti_tenantId_idx" ON "CobrancaPenalti"("tenantId");

-- CreateIndex
CREATE INDEX "CobrancaPenalti_partidaId_ordem_idx" ON "CobrancaPenalti"("partidaId", "ordem");
