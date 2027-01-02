-- Suggested places looked up on Google Maps are counted for each person and the whole site, as the
-- AI's answers are.
ALTER TABLE "AssistantUsage" ADD COLUMN "placeChecks" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "AiSiteUsage" ADD COLUMN "placeChecks" INTEGER NOT NULL DEFAULT 0;
