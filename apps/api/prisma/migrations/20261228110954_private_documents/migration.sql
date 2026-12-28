-- CreateEnum
CREATE TYPE "PrivateDocumentType" AS ENUM ('INSURANCE');

-- CreateTable
CREATE TABLE "PrivateDocument" (
    "id" UUID NOT NULL,
    "tripId" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "type" "PrivateDocumentType" NOT NULL,
    "issuer" TEXT,
    "number" TEXT,
    "phone" TEXT,
    "validFrom" DATE,
    "validUntil" DATE,
    "notes" TEXT,
    "sharedWithAll" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrivateDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrivateDocumentShare" (
    "documentId" UUID NOT NULL,
    "tripId" UUID NOT NULL,
    "userId" UUID NOT NULL,

    CONSTRAINT "PrivateDocumentShare_pkey" PRIMARY KEY ("documentId","userId")
);

-- CreateTable
CREATE TABLE "PrivateDocumentFile" (
    "id" UUID NOT NULL,
    "documentId" UUID NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrivateDocumentFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PrivateDocument_tripId_ownerId_idx" ON "PrivateDocument"("tripId", "ownerId");

-- CreateIndex
CREATE INDEX "PrivateDocumentShare_tripId_userId_idx" ON "PrivateDocumentShare"("tripId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "PrivateDocumentFile_storageKey_key" ON "PrivateDocumentFile"("storageKey");

-- CreateIndex
CREATE INDEX "PrivateDocumentFile_documentId_idx" ON "PrivateDocumentFile"("documentId");

-- AddForeignKey
ALTER TABLE "PrivateDocument" ADD CONSTRAINT "PrivateDocument_tripId_ownerId_fkey" FOREIGN KEY ("tripId", "ownerId") REFERENCES "TripMember"("tripId", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateDocumentShare" ADD CONSTRAINT "PrivateDocumentShare_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "PrivateDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateDocumentShare" ADD CONSTRAINT "PrivateDocumentShare_tripId_userId_fkey" FOREIGN KEY ("tripId", "userId") REFERENCES "TripMember"("tripId", "userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateDocumentFile" ADD CONSTRAINT "PrivateDocumentFile_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "PrivateDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;
