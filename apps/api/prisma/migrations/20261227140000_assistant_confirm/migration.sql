-- One row per confirmed suggestion card, so a repeated Confirm adds nothing.
CREATE TABLE "AssistantConfirm" (
    "userId" UUID NOT NULL,
    "key" UUID NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssistantConfirm_pkey" PRIMARY KEY ("userId","key")
);

ALTER TABLE "AssistantConfirm" ADD CONSTRAINT "AssistantConfirm_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
