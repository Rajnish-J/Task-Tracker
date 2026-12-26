-- Rolls back 0019_chat_approval.sql (CHAT-SAFE-01). Pending approvals are lost;
-- nothing they would have deleted is touched.
DROP TABLE IF EXISTS "ChatApproval"
