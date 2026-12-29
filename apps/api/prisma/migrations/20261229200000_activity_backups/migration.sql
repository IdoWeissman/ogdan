-- Backups: what the group can do instead of a plan, at the same time.
ALTER TYPE "ActivityStatus" ADD VALUE 'BACKUP';

ALTER TABLE "Activity" ADD COLUMN "backupForId" UUID;

CREATE INDEX "Activity_backupForId_position_idx" ON "Activity"("backupForId", "position");

ALTER TABLE "Activity" ADD CONSTRAINT "Activity_backupForId_fkey" FOREIGN KEY ("backupForId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;
