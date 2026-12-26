CREATE TABLE "ChatTokenUsage" (
	"userId" text NOT NULL,
	"day" text NOT NULL,
	"model" text NOT NULL,
	"replies" integer DEFAULT 0 NOT NULL,
	"inputTokens" integer DEFAULT 0 NOT NULL,
	"cachedInputTokens" integer DEFAULT 0 NOT NULL,
	"outputTokens" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "ChatTokenUsage_userId_day_model_pk" PRIMARY KEY("userId","day","model")
);
--> statement-breakpoint
ALTER TABLE "ChatTurn" ADD COLUMN "timing" jsonb;--> statement-breakpoint
ALTER TABLE "ChatTokenUsage" ADD CONSTRAINT "ChatTokenUsage_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ChatTokenUsage" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "ChatTokenUsage" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "ChatTokenUsage_owner" ON "ChatTokenUsage"
--> statement-breakpoint
CREATE POLICY "ChatTokenUsage_owner" ON "ChatTokenUsage" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
