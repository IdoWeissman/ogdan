-- More kinds of private documents, and a name for the ones that are none of them.
ALTER TYPE "PrivateDocumentType" ADD VALUE 'PASSPORT';
ALTER TYPE "PrivateDocumentType" ADD VALUE 'VISA';
ALTER TYPE "PrivateDocumentType" ADD VALUE 'DRIVING_LICENCE';
ALTER TYPE "PrivateDocumentType" ADD VALUE 'HEALTH';
ALTER TYPE "PrivateDocumentType" ADD VALUE 'OTHER';

ALTER TABLE "PrivateDocument" ADD COLUMN "title" TEXT;
