-- Hand-added: drizzle-kit does not emit extensions. Needed by FoodItem_searchText_trgm_idx.
-- If the role cannot create extensions, see scripts/apply-health-schema.mjs for the B-tree fallback.
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE TABLE "ActivityLog" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"logDate" date NOT NULL,
	"type" text NOT NULL,
	"steps" integer,
	"durationMin" integer,
	"distanceKm" real,
	"intensity" text DEFAULT 'moderate' NOT NULL,
	"caloriesBurned" integer,
	"notes" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "ActivityLog_type_check" CHECK ("ActivityLog"."type" in ('walking', 'jogging', 'running', 'cycling', 'gym', 'yoga', 'swimming', 'other')),
	CONSTRAINT "ActivityLog_intensity_check" CHECK ("ActivityLog"."intensity" in ('low', 'moderate', 'high')),
	CONSTRAINT "ActivityLog_values_nonnegative_check" CHECK (("ActivityLog"."steps" is null or "ActivityLog"."steps" >= 0)
        and ("ActivityLog"."durationMin" is null or "ActivityLog"."durationMin" >= 0)
        and ("ActivityLog"."distanceKm" is null or "ActivityLog"."distanceKm" >= 0)
        and ("ActivityLog"."caloriesBurned" is null or "ActivityLog"."caloriesBurned" >= 0))
);
--> statement-breakpoint
CREATE TABLE "BodyMetric" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"logDate" date NOT NULL,
	"weightKg" real NOT NULL,
	"bodyFatPct" real,
	"waistCm" real,
	"chestCm" real,
	"hipCm" real,
	"notes" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "BodyMetric_userId_logDate_key" UNIQUE("userId","logDate"),
	CONSTRAINT "BodyMetric_weightKg_check" CHECK ("BodyMetric"."weightKg" between 20 and 400),
	CONSTRAINT "BodyMetric_bodyFatPct_check" CHECK (("BodyMetric"."bodyFatPct" is null or "BodyMetric"."bodyFatPct" between 0 and 100)),
	CONSTRAINT "BodyMetric_measurements_check" CHECK (("BodyMetric"."waistCm" is null or "BodyMetric"."waistCm" > 0)
        and ("BodyMetric"."chestCm" is null or "BodyMetric"."chestCm" > 0)
        and ("BodyMetric"."hipCm" is null or "BodyMetric"."hipCm" > 0))
);
--> statement-breakpoint
CREATE TABLE "FoodEntry" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"mealLogId" text NOT NULL,
	"foodItemId" text,
	"foodName" text NOT NULL,
	"brand" text,
	"quantity" real NOT NULL,
	"unit" text NOT NULL,
	"quantityInBase" real NOT NULL,
	"calories" real NOT NULL,
	"proteinG" real DEFAULT 0 NOT NULL,
	"carbsG" real DEFAULT 0 NOT NULL,
	"sugarG" real DEFAULT 0 NOT NULL,
	"fatG" real DEFAULT 0 NOT NULL,
	"saturatedFatG" real DEFAULT 0 NOT NULL,
	"transFatG" real DEFAULT 0 NOT NULL,
	"fiberG" real DEFAULT 0 NOT NULL,
	"sodiumMg" real DEFAULT 0 NOT NULL,
	"potassiumMg" real DEFAULT 0 NOT NULL,
	"calciumMg" real DEFAULT 0 NOT NULL,
	"ironMg" real DEFAULT 0 NOT NULL,
	"magnesiumMg" real DEFAULT 0 NOT NULL,
	"zincMg" real DEFAULT 0 NOT NULL,
	"vitaminAMcg" real DEFAULT 0 NOT NULL,
	"vitaminCMg" real DEFAULT 0 NOT NULL,
	"vitaminDMcg" real DEFAULT 0 NOT NULL,
	"vitaminB12Mcg" real DEFAULT 0 NOT NULL,
	"folateMcg" real DEFAULT 0 NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "FoodEntry_unit_check" CHECK ("FoodEntry"."unit" in ('g', 'ml', 'piece')),
	CONSTRAINT "FoodEntry_quantity_check" CHECK ("FoodEntry"."quantity" > 0),
	CONSTRAINT "FoodEntry_quantityInBase_check" CHECK ("FoodEntry"."quantityInBase" > 0),
	CONSTRAINT "FoodEntry_nutrients_nonnegative_check" CHECK ("FoodEntry"."calories" >= 0 and "FoodEntry"."proteinG" >= 0 and "FoodEntry"."carbsG" >= 0 and "FoodEntry"."sugarG" >= 0 and "FoodEntry"."fatG" >= 0 and "FoodEntry"."saturatedFatG" >= 0 and "FoodEntry"."transFatG" >= 0 and "FoodEntry"."fiberG" >= 0 and "FoodEntry"."sodiumMg" >= 0 and "FoodEntry"."potassiumMg" >= 0 and "FoodEntry"."calciumMg" >= 0 and "FoodEntry"."ironMg" >= 0 and "FoodEntry"."magnesiumMg" >= 0 and "FoodEntry"."zincMg" >= 0 and "FoodEntry"."vitaminAMcg" >= 0 and "FoodEntry"."vitaminCMg" >= 0 and "FoodEntry"."vitaminDMcg" >= 0 and "FoodEntry"."vitaminB12Mcg" >= 0 and "FoodEntry"."folateMcg" >= 0)
);
--> statement-breakpoint
CREATE TABLE "FoodImportBatch" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"fileName" text NOT NULL,
	"format" text NOT NULL,
	"totalRows" integer DEFAULT 0 NOT NULL,
	"insertedRows" integer DEFAULT 0 NOT NULL,
	"updatedRows" integer DEFAULT 0 NOT NULL,
	"skippedRows" integer DEFAULT 0 NOT NULL,
	"errorRows" integer DEFAULT 0 NOT NULL,
	"status" text NOT NULL,
	"errors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "FoodImportBatch_status_check" CHECK ("FoodImportBatch"."status" in ('completed', 'failed')),
	CONSTRAINT "FoodImportBatch_counts_nonnegative_check" CHECK ("FoodImportBatch"."totalRows" >= 0 and "FoodImportBatch"."insertedRows" >= 0 and "FoodImportBatch"."updatedRows" >= 0 and "FoodImportBatch"."skippedRows" >= 0 and "FoodImportBatch"."errorRows" >= 0)
);
--> statement-breakpoint
CREATE TABLE "FoodItem" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"nameNormalized" text NOT NULL,
	"brand" text,
	"category" text DEFAULT 'other' NOT NULL,
	"cuisine" text DEFAULT 'indian' NOT NULL,
	"baseUnit" text DEFAULT 'g' NOT NULL,
	"servingLabel" text,
	"servingSizeG" real,
	"calories" real DEFAULT 0 NOT NULL,
	"proteinG" real DEFAULT 0 NOT NULL,
	"carbsG" real DEFAULT 0 NOT NULL,
	"sugarG" real DEFAULT 0 NOT NULL,
	"fatG" real DEFAULT 0 NOT NULL,
	"saturatedFatG" real DEFAULT 0 NOT NULL,
	"transFatG" real DEFAULT 0 NOT NULL,
	"fiberG" real DEFAULT 0 NOT NULL,
	"sodiumMg" real DEFAULT 0 NOT NULL,
	"potassiumMg" real DEFAULT 0 NOT NULL,
	"calciumMg" real DEFAULT 0 NOT NULL,
	"ironMg" real DEFAULT 0 NOT NULL,
	"magnesiumMg" real DEFAULT 0 NOT NULL,
	"zincMg" real DEFAULT 0 NOT NULL,
	"vitaminAMcg" real DEFAULT 0 NOT NULL,
	"vitaminCMg" real DEFAULT 0 NOT NULL,
	"vitaminDMcg" real DEFAULT 0 NOT NULL,
	"vitaminB12Mcg" real DEFAULT 0 NOT NULL,
	"folateMcg" real DEFAULT 0 NOT NULL,
	"source" text,
	"sourceRef" text,
	"isVerified" boolean DEFAULT false NOT NULL,
	"ownerUserId" text,
	"searchText" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "FoodItem_baseUnit_check" CHECK ("FoodItem"."baseUnit" in ('g', 'ml')),
	CONSTRAINT "FoodItem_servingSizeG_check" CHECK (("FoodItem"."servingSizeG" is null or "FoodItem"."servingSizeG" > 0)),
	CONSTRAINT "FoodItem_nutrients_nonnegative_check" CHECK ("FoodItem"."calories" >= 0 and "FoodItem"."proteinG" >= 0 and "FoodItem"."carbsG" >= 0 and "FoodItem"."sugarG" >= 0 and "FoodItem"."fatG" >= 0 and "FoodItem"."saturatedFatG" >= 0 and "FoodItem"."transFatG" >= 0 and "FoodItem"."fiberG" >= 0 and "FoodItem"."sodiumMg" >= 0 and "FoodItem"."potassiumMg" >= 0 and "FoodItem"."calciumMg" >= 0 and "FoodItem"."ironMg" >= 0 and "FoodItem"."magnesiumMg" >= 0 and "FoodItem"."zincMg" >= 0 and "FoodItem"."vitaminAMcg" >= 0 and "FoodItem"."vitaminCMg" >= 0 and "FoodItem"."vitaminDMcg" >= 0 and "FoodItem"."vitaminB12Mcg" >= 0 and "FoodItem"."folateMcg" >= 0)
);
--> statement-breakpoint
CREATE TABLE "HealthProfile" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"dateOfBirth" date,
	"sex" text DEFAULT 'male' NOT NULL,
	"heightCm" real NOT NULL,
	"currentWeightKg" real,
	"targetWeightKg" real,
	"activityLevel" text DEFAULT 'moderate' NOT NULL,
	"goal" text DEFAULT 'maintain' NOT NULL,
	"weeklyRateKg" real DEFAULT 0.5 NOT NULL,
	"calorieTarget" integer,
	"proteinTargetG" integer,
	"carbTargetG" integer,
	"fatTargetG" integer,
	"fiberTargetG" integer,
	"sugarLimitG" integer,
	"waterTargetMl" integer DEFAULT 3000 NOT NULL,
	"stepTarget" integer DEFAULT 8000 NOT NULL,
	"unitSystem" text DEFAULT 'metric' NOT NULL,
	"onboardingCompletedAt" timestamp,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "HealthProfile_userId_key" UNIQUE("userId"),
	CONSTRAINT "HealthProfile_sex_check" CHECK ("HealthProfile"."sex" in ('male', 'female', 'other')),
	CONSTRAINT "HealthProfile_activityLevel_check" CHECK ("HealthProfile"."activityLevel" in ('sedentary', 'light', 'moderate', 'active', 'very_active')),
	CONSTRAINT "HealthProfile_goal_check" CHECK ("HealthProfile"."goal" in ('lose', 'maintain', 'gain')),
	CONSTRAINT "HealthProfile_unitSystem_check" CHECK ("HealthProfile"."unitSystem" in ('metric')),
	CONSTRAINT "HealthProfile_heightCm_check" CHECK ("HealthProfile"."heightCm" between 50 and 300),
	CONSTRAINT "HealthProfile_currentWeightKg_check" CHECK (("HealthProfile"."currentWeightKg" is null or "HealthProfile"."currentWeightKg" between 20 and 400)),
	CONSTRAINT "HealthProfile_targetWeightKg_check" CHECK (("HealthProfile"."targetWeightKg" is null or "HealthProfile"."targetWeightKg" between 20 and 400)),
	CONSTRAINT "HealthProfile_weeklyRateKg_check" CHECK ("HealthProfile"."weeklyRateKg" >= 0),
	CONSTRAINT "HealthProfile_targets_check" CHECK (("HealthProfile"."calorieTarget" is null or "HealthProfile"."calorieTarget" > 0)
        and ("HealthProfile"."proteinTargetG" is null or "HealthProfile"."proteinTargetG" > 0)
        and ("HealthProfile"."carbTargetG" is null or "HealthProfile"."carbTargetG" > 0)
        and ("HealthProfile"."fatTargetG" is null or "HealthProfile"."fatTargetG" > 0)
        and ("HealthProfile"."fiberTargetG" is null or "HealthProfile"."fiberTargetG" > 0)
        and ("HealthProfile"."sugarLimitG" is null or "HealthProfile"."sugarLimitG" > 0)
        and "HealthProfile"."waterTargetMl" > 0
        and "HealthProfile"."stepTarget" > 0)
);
--> statement-breakpoint
CREATE TABLE "MealLog" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"logDate" date NOT NULL,
	"mealType" text NOT NULL,
	"notes" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "MealLog_mealType_check" CHECK ("MealLog"."mealType" in ('breakfast', 'lunch', 'dinner', 'snack'))
);
--> statement-breakpoint
CREATE TABLE "WaterLog" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"logDate" date NOT NULL,
	"amountMl" integer NOT NULL,
	"loggedAt" timestamp DEFAULT now() NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "WaterLog_amountMl_check" CHECK ("WaterLog"."amountMl" between 1 and 5000)
);
--> statement-breakpoint
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "BodyMetric" ADD CONSTRAINT "BodyMetric_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FoodEntry" ADD CONSTRAINT "FoodEntry_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FoodEntry" ADD CONSTRAINT "FoodEntry_mealLogId_MealLog_id_fk" FOREIGN KEY ("mealLogId") REFERENCES "public"."MealLog"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FoodEntry" ADD CONSTRAINT "FoodEntry_foodItemId_FoodItem_id_fk" FOREIGN KEY ("foodItemId") REFERENCES "public"."FoodItem"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FoodImportBatch" ADD CONSTRAINT "FoodImportBatch_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "FoodItem" ADD CONSTRAINT "FoodItem_ownerUserId_user_id_fk" FOREIGN KEY ("ownerUserId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "HealthProfile" ADD CONSTRAINT "HealthProfile_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "MealLog" ADD CONSTRAINT "MealLog_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "WaterLog" ADD CONSTRAINT "WaterLog_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ActivityLog_userId_logDate_idx" ON "ActivityLog" USING btree ("userId","logDate");--> statement-breakpoint
CREATE INDEX "FoodEntry_mealLogId_idx" ON "FoodEntry" USING btree ("mealLogId");--> statement-breakpoint
CREATE INDEX "FoodEntry_userId_createdAt_idx" ON "FoodEntry" USING btree ("userId","createdAt");--> statement-breakpoint
CREATE INDEX "FoodEntry_foodItemId_idx" ON "FoodEntry" USING btree ("foodItemId");--> statement-breakpoint
CREATE INDEX "FoodImportBatch_userId_createdAt_idx" ON "FoodImportBatch" USING btree ("userId","createdAt");--> statement-breakpoint
CREATE INDEX "FoodItem_nameNormalized_idx" ON "FoodItem" USING btree ("nameNormalized");--> statement-breakpoint
CREATE INDEX "FoodItem_ownerUserId_idx" ON "FoodItem" USING btree ("ownerUserId");--> statement-breakpoint
CREATE INDEX "FoodItem_category_idx" ON "FoodItem" USING btree ("category");--> statement-breakpoint
CREATE INDEX "FoodItem_searchText_trgm_idx" ON "FoodItem" USING gin ("searchText" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "FoodItem_global_nameNormalized_brand_key" ON "FoodItem" USING btree ("nameNormalized",coalesce("brand", '')) WHERE "FoodItem"."ownerUserId" is null;--> statement-breakpoint
CREATE INDEX "MealLog_userId_logDate_idx" ON "MealLog" USING btree ("userId","logDate");--> statement-breakpoint
CREATE INDEX "WaterLog_userId_logDate_idx" ON "WaterLog" USING btree ("userId","logDate");