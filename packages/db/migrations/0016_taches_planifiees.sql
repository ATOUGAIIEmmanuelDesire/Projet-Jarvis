CREATE TABLE "scheduled_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"run_at" timestamp with time zone NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 3 NOT NULL,
	"dedup_key" text,
	"last_error" text,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "scheduled_jobs_dedup" ON "scheduled_jobs" USING btree ("dedup_key");--> statement-breakpoint
CREATE INDEX "scheduled_jobs_due" ON "scheduled_jobs" USING btree ("status","run_at");--> statement-breakpoint
ALTER TABLE scheduled_jobs ADD CONSTRAINT scheduled_jobs_status CHECK (status IN ('pending', 'running', 'done', 'failed'));--> statement-breakpoint
ALTER TABLE scheduled_jobs ADD CONSTRAINT scheduled_jobs_attempts CHECK (attempts >= 0 AND max_attempts >= 1);
