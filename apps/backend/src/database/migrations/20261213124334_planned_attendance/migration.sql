CREATE TYPE "planned_attendance_mode" AS ENUM('OFF', 'AUTO', 'CONFIRM');--> statement-breakpoint
CREATE TYPE "time_entry_source" AS ENUM('CHECK_IN', 'MANUAL', 'PLANNING_AUTO', 'PLANNING_CONFIRMED');--> statement-breakpoint
ALTER TABLE "organization_units" ADD COLUMN "planned_attendance_mode" "planned_attendance_mode" DEFAULT 'OFF'::"planned_attendance_mode" NOT NULL;--> statement-breakpoint
ALTER TABLE "organization_units" ADD COLUMN "planned_attendance_mode_changed_at" timestamp;--> statement-breakpoint
ALTER TABLE "shift_instances" ADD COLUMN "planned_attendance_applied_at" timestamp;--> statement-breakpoint
ALTER TABLE "shift_instances" ADD COLUMN "planned_attendance_applied_by_id" text;--> statement-breakpoint
ALTER TABLE "time_entries" ADD COLUMN "source" "time_entry_source";--> statement-breakpoint
CREATE INDEX "idx_si_planned_attendance_applied_by_id" ON "shift_instances" ("planned_attendance_applied_by_id");--> statement-breakpoint
ALTER TABLE "shift_instances" ADD CONSTRAINT "shift_instances_planned_attendance_applied_by_id_users_id_fkey" FOREIGN KEY ("planned_attendance_applied_by_id") REFERENCES "users"("id") ON DELETE SET NULL;