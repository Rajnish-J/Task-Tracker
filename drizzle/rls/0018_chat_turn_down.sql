-- Rolls back 0018_chat_turn.sql (CHAT-TURN-01). Turn records are lost; messages
-- are kept.
ALTER TABLE "ChatMessage" DROP COLUMN IF EXISTS "turnId"
--> statement-breakpoint
DROP TABLE IF EXISTS "ChatTurn"
