CREATE TABLE "ChatApproval" (
	"id" text PRIMARY KEY NOT NULL,
	"conversationId" text NOT NULL,
	"tool" text NOT NULL,
	"args" jsonb NOT NULL,
	"label" text,
	"labelEnc" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"expiresAt" timestamp NOT NULL,
	"decidedAt" timestamp
);
--> statement-breakpoint
ALTER TABLE "ChatApproval" ADD CONSTRAINT "ChatApproval_conversationId_Conversation_id_fk" FOREIGN KEY ("conversationId") REFERENCES "public"."Conversation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ChatApproval_conversationId_idx" ON "ChatApproval" USING btree ("conversationId");
--> statement-breakpoint
ALTER TABLE "ChatApproval" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "ChatApproval" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "ChatApproval_parent" ON "ChatApproval"
--> statement-breakpoint
CREATE POLICY "ChatApproval_parent" ON "ChatApproval" FOR ALL USING (EXISTS (SELECT 1 FROM "Conversation" p WHERE p."id" = "ChatApproval"."conversationId")) WITH CHECK (EXISTS (SELECT 1 FROM "Conversation" p WHERE p."id" = "ChatApproval"."conversationId"))
