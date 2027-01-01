-- Suggested places looked up on Google Maps are counted for the whole site, as the AI's answers are.
ALTER TABLE "AiSiteUsage" ADD COLUMN "placeChecks" INTEGER NOT NULL DEFAULT 0;
