CREATE TABLE "ChatTurn" (
	"id" text PRIMARY KEY NOT NULL,
	"conversationId" text NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"model" text NOT NULL,
	"errorCode" text,
	"inputTokens" integer,
	"outputTokens" integer,
	"stopRequestedAt" timestamp,
	"startedAt" timestamp DEFAULT now() NOT NULL,
	"endedAt" timestamp
);
--> statement-breakpoint
ALTER TABLE "ChatMessage" ADD COLUMN "turnId" text;--> statement-breakpoint
ALTER TABLE "ChatTurn" ADD CONSTRAINT "ChatTurn_conversationId_Conversation_id_fk" FOREIGN KEY ("conversationId") REFERENCES "public"."Conversation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ChatTurn_conversationId_idx" ON "ChatTurn" USING btree ("conversationId");--> statement-breakpoint
CREATE UNIQUE INDEX "ChatTurn_one_running_idx" ON "ChatTurn" USING btree ("conversationId") WHERE "ChatTurn"."status" = 'running';--> statement-breakpoint
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_turnId_ChatTurn_id_fk" FOREIGN KEY ("turnId") REFERENCES "public"."ChatTurn"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ChatTurn" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "ChatTurn" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "ChatTurn_parent" ON "ChatTurn"
--> statement-breakpoint
CREATE POLICY "ChatTurn_parent" ON "ChatTurn" FOR ALL USING (EXISTS (SELECT 1 FROM "Conversation" p WHERE p."id" = "ChatTurn"."conversationId")) WITH CHECK (EXISTS (SELECT 1 FROM "Conversation" p WHERE p."id" = "ChatTurn"."conversationId"))
