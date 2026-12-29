-- CreateTable
CREATE TABLE "PrivateDocumentSeen" (
    "documentId" UUID NOT NULL,
    "userId" UUID NOT NULL,

    CONSTRAINT "PrivateDocumentSeen_pkey" PRIMARY KEY ("documentId","userId")
);

-- CreateIndex
CREATE INDEX "PrivateDocumentSeen_userId_idx" ON "PrivateDocumentSeen"("userId");

-- AddForeignKey
ALTER TABLE "PrivateDocumentSeen" ADD CONSTRAINT "PrivateDocumentSeen_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "PrivateDocument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateDocumentSeen" ADD CONSTRAINT "PrivateDocumentSeen_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- What is shared already isn't new to anyone.
INSERT INTO "PrivateDocumentSeen" ("documentId", "userId")
SELECT d."id", m."userId"
FROM "PrivateDocument" d
JOIN "TripMember" m ON m."tripId" = d."tripId" AND m."userId" <> d."ownerId"
WHERE d."sharedWithAll"
   OR EXISTS (SELECT 1 FROM "PrivateDocumentShare" s WHERE s."documentId" = d."id" AND s."userId" = m."userId");
