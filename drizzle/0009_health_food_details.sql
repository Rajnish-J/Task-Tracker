ALTER TABLE "FoodItem" ADD COLUMN "aliases" text[];--> statement-breakpoint
ALTER TABLE "FoodItem" ADD COLUMN "diet" text;--> statement-breakpoint
ALTER TABLE "FoodItem" ADD COLUMN "servings" jsonb;--> statement-breakpoint
ALTER TABLE "FoodItem" ADD COLUMN "providedNutrients" text[];--> statement-breakpoint
ALTER TABLE "FoodItem" ADD COLUMN "editedAt" timestamp;--> statement-breakpoint
ALTER TABLE "FoodItem" ADD COLUMN "editedByUserId" text;--> statement-breakpoint
ALTER TABLE "FoodItem" ADD CONSTRAINT "FoodItem_editedByUserId_user_id_fk" FOREIGN KEY ("editedByUserId") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;