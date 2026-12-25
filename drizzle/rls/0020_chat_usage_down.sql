-- Rolls back 0020_chat_usage.sql (CHAT-LIMIT-03). Token counts in these two
-- columns are lost; chats are untouched.
ALTER TABLE "ChatTurn" DROP COLUMN IF EXISTS "cachedInputTokens"
--> statement-breakpoint
ALTER TABLE "ChatTurn" DROP COLUMN IF EXISTS "backupModel"
