-- Rolls back 0023_chat_approval_args.sql (CHAT-TRACK-04). Health and finance
-- requests still waiting for an answer can no longer be run, so they are closed.
UPDATE "ChatApproval" SET "status" = 'cancelled', "decidedAt" = now() WHERE "status" = 'pending' AND "argsEnc" IS NOT NULL
--> statement-breakpoint
ALTER TABLE "ChatApproval" DROP COLUMN IF EXISTS "argsEnc"
