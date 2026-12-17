ALTER TABLE "shift_instance_invites" ADD COLUMN "status_changed_at" timestamp DEFAULT now();--> statement-breakpoint
ALTER TABLE "shift_instance_invites" ADD COLUMN "seat_offered_at" timestamp;