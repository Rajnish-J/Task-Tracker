-- Rolls back 0022_chat_tokens.sql (CHAT-LIMIT-03, CHAT-SPEED-01). The token
-- totals and saved timings are lost; chats are untouched.
DROP TABLE IF EXISTS "ChatTokenUsage"
--> statement-breakpoint
ALTER TABLE "ChatTurn" DROP COLUMN IF EXISTS "timing"
