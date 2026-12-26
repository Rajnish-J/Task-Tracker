-- Rolls back 0021_chat_allowance.sql (CHAT-LIMIT-04). The day's counts are lost.
DROP TABLE IF EXISTS "ChatUsage"
