ALTER TABLE "ActivityLog" DROP CONSTRAINT IF EXISTS "ActivityLog_values_nonnegative_check";--> statement-breakpoint
ALTER TABLE "ActivityLog" ADD COLUMN "caloriesBurnedManual" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_values_range_check" CHECK (("ActivityLog"."steps" is null or "ActivityLog"."steps" between 0 and 100000)
        and ("ActivityLog"."durationMin" is null or "ActivityLog"."durationMin" between 1 and 1440)
        and ("ActivityLog"."distanceKm" is null or "ActivityLog"."distanceKm" between 0 and 500)
        and ("ActivityLog"."caloriesBurned" is null or "ActivityLog"."caloriesBurned" between 0 and 10000));--> statement-breakpoint
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_steps_or_duration_check" CHECK ("ActivityLog"."steps" is not null or "ActivityLog"."durationMin" is not null);