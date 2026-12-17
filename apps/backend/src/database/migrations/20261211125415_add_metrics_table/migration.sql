CREATE TABLE "metrics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"recorded_at" timestamp DEFAULT now() NOT NULL,
	"key" text NOT NULL,
	"value" numeric NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_metrics_key_recorded_at" ON "metrics" ("key","recorded_at");