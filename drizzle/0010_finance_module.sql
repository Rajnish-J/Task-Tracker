CREATE TABLE "FinanceAccount" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"name" text NOT NULL,
	"nameNormalized" text NOT NULL,
	"type" text DEFAULT 'bank' NOT NULL,
	"openingBalanceMinor" bigint DEFAULT 0 NOT NULL,
	"openingDate" date,
	"icon" text,
	"color" text,
	"sortOrder" integer DEFAULT 0 NOT NULL,
	"archivedAt" timestamp,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "FinanceAccount_userId_nameNormalized_key" UNIQUE("userId","nameNormalized"),
	CONSTRAINT "FinanceAccount_type_check" CHECK ("FinanceAccount"."type" in ('bank', 'cash', 'wallet', 'card', 'other')),
	CONSTRAINT "FinanceAccount_openingBalanceMinor_check" CHECK (abs("FinanceAccount"."openingBalanceMinor") <= 1000000000)
);
--> statement-breakpoint
CREATE TABLE "FinanceBudget" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"categoryId" text NOT NULL,
	"month" date,
	"amountMinor" bigint NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "FinanceBudget_amountMinor_check" CHECK ("FinanceBudget"."amountMinor" > 0 and "FinanceBudget"."amountMinor" <= 1000000000),
	CONSTRAINT "FinanceBudget_month_check" CHECK (("FinanceBudget"."month" is null or extract(day from "FinanceBudget"."month") = 1))
);
--> statement-breakpoint
CREATE TABLE "FinanceCategory" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"kind" text NOT NULL,
	"parentId" text,
	"name" text NOT NULL,
	"nameNormalized" text NOT NULL,
	"icon" text,
	"color" text,
	"sortOrder" integer DEFAULT 0 NOT NULL,
	"archivedAt" timestamp,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "FinanceCategory_kind_check" CHECK ("FinanceCategory"."kind" in ('income', 'expense')),
	CONSTRAINT "FinanceCategory_parentId_check" CHECK ("FinanceCategory"."parentId" is null or "FinanceCategory"."parentId" <> "FinanceCategory"."id")
);
--> statement-breakpoint
CREATE TABLE "FinanceCategoryMapping" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"kind" text NOT NULL,
	"sourceCategoryNormalized" text NOT NULL,
	"sourceSubcategoryNormalized" text DEFAULT '' NOT NULL,
	"categoryId" text NOT NULL,
	"subcategoryId" text,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "FinanceCategoryMapping_userId_kind_source_key" UNIQUE("userId","kind","sourceCategoryNormalized","sourceSubcategoryNormalized"),
	CONSTRAINT "FinanceCategoryMapping_kind_check" CHECK ("FinanceCategoryMapping"."kind" in ('income', 'expense'))
);
--> statement-breakpoint
CREATE TABLE "FinanceImportBatch" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"fileName" text NOT NULL,
	"format" text NOT NULL,
	"options" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"totalRows" integer DEFAULT 0 NOT NULL,
	"insertedRows" integer DEFAULT 0 NOT NULL,
	"skippedRows" integer DEFAULT 0 NOT NULL,
	"duplicateRows" integer DEFAULT 0 NOT NULL,
	"checkpointRows" integer DEFAULT 0 NOT NULL,
	"adjustmentRows" integer DEFAULT 0 NOT NULL,
	"errorRows" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'completed' NOT NULL,
	"errors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"undoneAt" timestamp,
	CONSTRAINT "FinanceImportBatch_format_check" CHECK ("FinanceImportBatch"."format" in ('monthly_sheets', 'money_manager')),
	CONSTRAINT "FinanceImportBatch_status_check" CHECK ("FinanceImportBatch"."status" in ('completed', 'failed', 'undone')),
	CONSTRAINT "FinanceImportBatch_counts_check" CHECK ("FinanceImportBatch"."totalRows" >= 0 and "FinanceImportBatch"."insertedRows" >= 0 and "FinanceImportBatch"."skippedRows" >= 0
        and "FinanceImportBatch"."duplicateRows" >= 0 and "FinanceImportBatch"."checkpointRows" >= 0
        and "FinanceImportBatch"."adjustmentRows" >= 0 and "FinanceImportBatch"."errorRows" >= 0)
);
--> statement-breakpoint
CREATE TABLE "FinanceRecurringOccurrence" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"ruleId" text NOT NULL,
	"month" date NOT NULL,
	"status" text NOT NULL,
	"transactionId" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "FinanceRecurringOccurrence_ruleId_month_key" UNIQUE("ruleId","month"),
	CONSTRAINT "FinanceRecurringOccurrence_status_check" CHECK ("FinanceRecurringOccurrence"."status" in ('posted', 'skipped')),
	CONSTRAINT "FinanceRecurringOccurrence_month_check" CHECK (extract(day from "FinanceRecurringOccurrence"."month") = 1)
);
--> statement-breakpoint
CREATE TABLE "FinanceRecurringRule" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"kind" text NOT NULL,
	"accountId" text NOT NULL,
	"toAccountId" text,
	"categoryId" text,
	"subcategoryId" text,
	"amountMinor" bigint NOT NULL,
	"description" text,
	"dayOfMonth" smallint NOT NULL,
	"startMonth" date NOT NULL,
	"endMonth" date,
	"mode" text DEFAULT 'confirm' NOT NULL,
	"pausedAt" timestamp,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "FinanceRecurringRule_kind_check" CHECK ("FinanceRecurringRule"."kind" in ('income', 'expense', 'transfer')),
	CONSTRAINT "FinanceRecurringRule_mode_check" CHECK ("FinanceRecurringRule"."mode" in ('confirm', 'auto')),
	CONSTRAINT "FinanceRecurringRule_transfer_check" CHECK ("FinanceRecurringRule"."kind" <> 'transfer' or ("FinanceRecurringRule"."toAccountId" is not null and "FinanceRecurringRule"."toAccountId" <> "FinanceRecurringRule"."accountId")),
	CONSTRAINT "FinanceRecurringRule_toAccount_check" CHECK ("FinanceRecurringRule"."kind" = 'transfer' or "FinanceRecurringRule"."toAccountId" is null),
	CONSTRAINT "FinanceRecurringRule_category_required_check" CHECK ("FinanceRecurringRule"."kind" not in ('income', 'expense') or "FinanceRecurringRule"."categoryId" is not null),
	CONSTRAINT "FinanceRecurringRule_category_forbidden_check" CHECK ("FinanceRecurringRule"."kind" <> 'transfer' or ("FinanceRecurringRule"."categoryId" is null and "FinanceRecurringRule"."subcategoryId" is null)),
	CONSTRAINT "FinanceRecurringRule_amountMinor_check" CHECK ("FinanceRecurringRule"."amountMinor" > 0 and "FinanceRecurringRule"."amountMinor" <= 1000000000),
	CONSTRAINT "FinanceRecurringRule_dayOfMonth_check" CHECK ("FinanceRecurringRule"."dayOfMonth" between 1 and 31),
	CONSTRAINT "FinanceRecurringRule_months_check" CHECK (extract(day from "FinanceRecurringRule"."startMonth") = 1
        and ("FinanceRecurringRule"."endMonth" is null or extract(day from "FinanceRecurringRule"."endMonth") = 1 and "FinanceRecurringRule"."endMonth" >= "FinanceRecurringRule"."startMonth"))
);
--> statement-breakpoint
CREATE TABLE "FinanceSettings" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"defaultAccountId" text,
	"setupCompletedAt" timestamp,
	"weekStartsOn" smallint DEFAULT 1 NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "FinanceSettings_userId_key" UNIQUE("userId"),
	CONSTRAINT "FinanceSettings_weekStartsOn_check" CHECK ("FinanceSettings"."weekStartsOn" between 0 and 6)
);
--> statement-breakpoint
CREATE TABLE "FinanceTransaction" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"kind" text NOT NULL,
	"accountId" text NOT NULL,
	"toAccountId" text,
	"categoryId" text,
	"subcategoryId" text,
	"amountMinor" bigint NOT NULL,
	"occurredOn" date NOT NULL,
	"occurredAt" timestamp with time zone,
	"description" text,
	"recurringRuleId" text,
	"importBatchId" text,
	"importFingerprint" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "FinanceTransaction_kind_check" CHECK ("FinanceTransaction"."kind" in ('income', 'expense', 'transfer', 'adjustment')),
	CONSTRAINT "FinanceTransaction_transfer_check" CHECK ("FinanceTransaction"."kind" <> 'transfer' or ("FinanceTransaction"."toAccountId" is not null and "FinanceTransaction"."toAccountId" <> "FinanceTransaction"."accountId")),
	CONSTRAINT "FinanceTransaction_toAccount_check" CHECK ("FinanceTransaction"."kind" = 'transfer' or "FinanceTransaction"."toAccountId" is null),
	CONSTRAINT "FinanceTransaction_category_required_check" CHECK ("FinanceTransaction"."kind" not in ('income', 'expense') or "FinanceTransaction"."categoryId" is not null),
	CONSTRAINT "FinanceTransaction_category_forbidden_check" CHECK ("FinanceTransaction"."kind" not in ('transfer', 'adjustment') or ("FinanceTransaction"."categoryId" is null and "FinanceTransaction"."subcategoryId" is null)),
	CONSTRAINT "FinanceTransaction_amount_positive_check" CHECK ("FinanceTransaction"."kind" = 'adjustment' or "FinanceTransaction"."amountMinor" > 0),
	CONSTRAINT "FinanceTransaction_adjustment_nonzero_check" CHECK ("FinanceTransaction"."kind" <> 'adjustment' or "FinanceTransaction"."amountMinor" <> 0),
	CONSTRAINT "FinanceTransaction_amount_max_check" CHECK (abs("FinanceTransaction"."amountMinor") <= 1000000000)
);
--> statement-breakpoint
ALTER TABLE "FinanceAccount" ADD CONSTRAINT "FinanceAccount_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceBudget" ADD CONSTRAINT "FinanceBudget_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceBudget" ADD CONSTRAINT "FinanceBudget_categoryId_FinanceCategory_id_fk" FOREIGN KEY ("categoryId") REFERENCES "public"."FinanceCategory"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceCategory" ADD CONSTRAINT "FinanceCategory_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceCategory" ADD CONSTRAINT "FinanceCategory_parentId_FinanceCategory_id_fk" FOREIGN KEY ("parentId") REFERENCES "public"."FinanceCategory"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceCategoryMapping" ADD CONSTRAINT "FinanceCategoryMapping_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceCategoryMapping" ADD CONSTRAINT "FinanceCategoryMapping_categoryId_FinanceCategory_id_fk" FOREIGN KEY ("categoryId") REFERENCES "public"."FinanceCategory"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceCategoryMapping" ADD CONSTRAINT "FinanceCategoryMapping_subcategoryId_FinanceCategory_id_fk" FOREIGN KEY ("subcategoryId") REFERENCES "public"."FinanceCategory"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceImportBatch" ADD CONSTRAINT "FinanceImportBatch_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceRecurringOccurrence" ADD CONSTRAINT "FinanceRecurringOccurrence_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceRecurringOccurrence" ADD CONSTRAINT "FinanceRecurringOccurrence_ruleId_FinanceRecurringRule_id_fk" FOREIGN KEY ("ruleId") REFERENCES "public"."FinanceRecurringRule"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceRecurringOccurrence" ADD CONSTRAINT "FinanceRecurringOccurrence_transactionId_FinanceTransaction_id_fk" FOREIGN KEY ("transactionId") REFERENCES "public"."FinanceTransaction"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceRecurringRule" ADD CONSTRAINT "FinanceRecurringRule_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceRecurringRule" ADD CONSTRAINT "FinanceRecurringRule_accountId_FinanceAccount_id_fk" FOREIGN KEY ("accountId") REFERENCES "public"."FinanceAccount"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceRecurringRule" ADD CONSTRAINT "FinanceRecurringRule_toAccountId_FinanceAccount_id_fk" FOREIGN KEY ("toAccountId") REFERENCES "public"."FinanceAccount"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceRecurringRule" ADD CONSTRAINT "FinanceRecurringRule_categoryId_FinanceCategory_id_fk" FOREIGN KEY ("categoryId") REFERENCES "public"."FinanceCategory"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceRecurringRule" ADD CONSTRAINT "FinanceRecurringRule_subcategoryId_FinanceCategory_id_fk" FOREIGN KEY ("subcategoryId") REFERENCES "public"."FinanceCategory"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceSettings" ADD CONSTRAINT "FinanceSettings_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceSettings" ADD CONSTRAINT "FinanceSettings_defaultAccountId_FinanceAccount_id_fk" FOREIGN KEY ("defaultAccountId") REFERENCES "public"."FinanceAccount"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_accountId_FinanceAccount_id_fk" FOREIGN KEY ("accountId") REFERENCES "public"."FinanceAccount"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_toAccountId_FinanceAccount_id_fk" FOREIGN KEY ("toAccountId") REFERENCES "public"."FinanceAccount"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_categoryId_FinanceCategory_id_fk" FOREIGN KEY ("categoryId") REFERENCES "public"."FinanceCategory"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_subcategoryId_FinanceCategory_id_fk" FOREIGN KEY ("subcategoryId") REFERENCES "public"."FinanceCategory"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_recurringRuleId_FinanceRecurringRule_id_fk" FOREIGN KEY ("recurringRuleId") REFERENCES "public"."FinanceRecurringRule"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_importBatchId_FinanceImportBatch_id_fk" FOREIGN KEY ("importBatchId") REFERENCES "public"."FinanceImportBatch"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "FinanceBudget_userId_categoryId_month_key" ON "FinanceBudget" USING btree ("userId","categoryId",coalesce("month", '0001-01-01'::date));--> statement-breakpoint
CREATE INDEX "FinanceBudget_categoryId_idx" ON "FinanceBudget" USING btree ("categoryId");--> statement-breakpoint
CREATE UNIQUE INDEX "FinanceCategory_userId_kind_parentId_nameNormalized_key" ON "FinanceCategory" USING btree ("userId","kind",coalesce("parentId", ''),"nameNormalized");--> statement-breakpoint
CREATE INDEX "FinanceCategory_userId_kind_parentId_idx" ON "FinanceCategory" USING btree ("userId","kind","parentId");--> statement-breakpoint
CREATE INDEX "FinanceCategory_parentId_idx" ON "FinanceCategory" USING btree ("parentId");--> statement-breakpoint
CREATE INDEX "FinanceCategoryMapping_categoryId_idx" ON "FinanceCategoryMapping" USING btree ("categoryId");--> statement-breakpoint
CREATE INDEX "FinanceCategoryMapping_subcategoryId_idx" ON "FinanceCategoryMapping" USING btree ("subcategoryId") WHERE "FinanceCategoryMapping"."subcategoryId" is not null;--> statement-breakpoint
CREATE INDEX "FinanceImportBatch_userId_createdAt_idx" ON "FinanceImportBatch" USING btree ("userId","createdAt");--> statement-breakpoint
CREATE INDEX "FinanceRecurringOccurrence_userId_month_idx" ON "FinanceRecurringOccurrence" USING btree ("userId","month");--> statement-breakpoint
CREATE INDEX "FinanceRecurringOccurrence_transactionId_idx" ON "FinanceRecurringOccurrence" USING btree ("transactionId") WHERE "FinanceRecurringOccurrence"."transactionId" is not null;--> statement-breakpoint
CREATE INDEX "FinanceRecurringRule_userId_idx" ON "FinanceRecurringRule" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "FinanceTransaction_userId_occurredOn_idx" ON "FinanceTransaction" USING btree ("userId","occurredOn");--> statement-breakpoint
CREATE INDEX "FinanceTransaction_userId_accountId_occurredOn_idx" ON "FinanceTransaction" USING btree ("userId","accountId","occurredOn");--> statement-breakpoint
CREATE INDEX "FinanceTransaction_userId_toAccountId_occurredOn_idx" ON "FinanceTransaction" USING btree ("userId","toAccountId","occurredOn") WHERE "FinanceTransaction"."toAccountId" is not null;--> statement-breakpoint
CREATE INDEX "FinanceTransaction_userId_categoryId_occurredOn_idx" ON "FinanceTransaction" USING btree ("userId","categoryId","occurredOn");--> statement-breakpoint
CREATE INDEX "FinanceTransaction_subcategoryId_idx" ON "FinanceTransaction" USING btree ("subcategoryId") WHERE "FinanceTransaction"."subcategoryId" is not null;--> statement-breakpoint
CREATE INDEX "FinanceTransaction_importBatchId_idx" ON "FinanceTransaction" USING btree ("importBatchId");--> statement-breakpoint
CREATE INDEX "FinanceTransaction_userId_importFingerprint_idx" ON "FinanceTransaction" USING btree ("userId","importFingerprint") WHERE "FinanceTransaction"."importFingerprint" is not null;--> statement-breakpoint
CREATE INDEX "FinanceTransaction_recurringRuleId_idx" ON "FinanceTransaction" USING btree ("recurringRuleId") WHERE "FinanceTransaction"."recurringRuleId" is not null;