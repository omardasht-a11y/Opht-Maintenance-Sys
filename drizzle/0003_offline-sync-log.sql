CREATE TABLE "sync_log" (
	"client_op_id" uuid PRIMARY KEY NOT NULL,
	"op_type" varchar(40) NOT NULL,
	"entity_id" uuid,
	"result" varchar(20) NOT NULL,
	"error" text,
	"actor_user_id" uuid,
	"applied_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sync_log" ADD CONSTRAINT "sync_log_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;