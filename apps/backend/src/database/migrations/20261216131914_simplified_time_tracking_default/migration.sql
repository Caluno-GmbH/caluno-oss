ALTER TABLE "organization_units" ALTER COLUMN "planned_attendance_mode" SET DEFAULT 'AUTO'::"planned_attendance_mode";--> statement-breakpoint
ALTER TABLE "organization_units" ALTER COLUMN "planned_attendance_mode_changed_at" SET DEFAULT now();--> statement-breakpoint
ALTER TABLE "organization_units" ALTER COLUMN "check_in_time_tracking_enabled" SET DEFAULT false;