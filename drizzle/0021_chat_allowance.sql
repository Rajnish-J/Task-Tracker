CREATE TABLE "ChatUsage" (
	"userId" text NOT NULL,
	"day" text NOT NULL,
	"replies" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "ChatUsage_userId_day_pk" PRIMARY KEY("userId","day")
);
--> statement-breakpoint
ALTER TABLE "ChatUsage" ADD CONSTRAINT "ChatUsage_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ChatUsage" ENABLE ROW LEVEL SECURITY
--> statement-breakpoint
ALTER TABLE "ChatUsage" FORCE ROW LEVEL SECURITY
--> statement-breakpoint
DROP POLICY IF EXISTS "ChatUsage_owner" ON "ChatUsage"
--> statement-breakpoint
CREATE POLICY "ChatUsage_owner" ON "ChatUsage" FOR ALL USING ("userId" = app_uid()) WITH CHECK ("userId" = app_uid())
