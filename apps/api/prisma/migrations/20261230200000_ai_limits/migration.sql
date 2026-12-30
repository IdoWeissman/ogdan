-- AlterTable
ALTER TABLE "AssistantUsage" ADD COLUMN "reads" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "AiSiteUsage" (
    "day" DATE NOT NULL,
    "questions" INTEGER NOT NULL DEFAULT 0,
    "reads" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AiSiteUsage_pkey" PRIMARY KEY ("day")
);
