ALTER TYPE "email_delivery_status" ADD VALUE 'BLOCKLISTED';--> statement-breakpoint
ALTER TYPE "email_delivery_status" ADD VALUE 'DEFERRED';--> statement-breakpoint
ALTER TYPE "email_delivery_status" ADD VALUE 'DELIVERED';--> statement-breakpoint
ALTER TYPE "email_delivery_status" ADD VALUE 'DROPPED';--> statement-breakpoint
ALTER TYPE "email_delivery_status" ADD VALUE 'MAILBOX_NOT_FOUND';--> statement-breakpoint
ALTER TYPE "email_delivery_status" ADD VALUE 'SPAM';--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN "provider_status_at" timestamp;