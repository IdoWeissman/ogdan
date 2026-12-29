-- Files stored before encryption keep false until the API encrypts them (ADR 0005).
ALTER TABLE "PrivateDocumentFile" ADD COLUMN "encrypted" BOOLEAN NOT NULL DEFAULT false;
