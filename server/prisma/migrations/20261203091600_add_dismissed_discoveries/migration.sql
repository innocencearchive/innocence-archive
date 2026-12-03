-- CreateTable
CREATE TABLE IF NOT EXISTS "dismissed_discoveries" (
    "id" SERIAL NOT NULL,
    "mediaType" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "title" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dismissed_discoveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "dismissed_discoveries_mediaType_externalId_key" ON "dismissed_discoveries"("mediaType", "externalId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "dismissed_discoveries_mediaType_idx" ON "dismissed_discoveries"("mediaType");
