-- CreateTable
CREATE TABLE "AtletaPartida" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tenantId" TEXT NOT NULL,
    "partidaId" TEXT NOT NULL,
    "atletaId" TEXT NOT NULL,
    "timeId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AtletaPartida_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AtletaPartida_partidaId_fkey" FOREIGN KEY ("partidaId") REFERENCES "Partida" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AtletaPartida_atletaId_fkey" FOREIGN KEY ("atletaId") REFERENCES "Atleta" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "AtletaPartida_tenantId_idx" ON "AtletaPartida"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "AtletaPartida_partidaId_atletaId_key" ON "AtletaPartida"("partidaId", "atletaId");

-- CreateIndex
CREATE UNIQUE INDEX "AtletaPartida_partidaId_timeId_numero_key" ON "AtletaPartida"("partidaId", "timeId", "numero");

