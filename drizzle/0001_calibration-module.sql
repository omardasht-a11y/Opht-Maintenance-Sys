CREATE TYPE "public"."calibration_result" AS ENUM('pass', 'fail');--> statement-breakpoint
CREATE TABLE "calibration_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"device_id" uuid NOT NULL,
	"work_order_id" uuid,
	"reference_standard_id" uuid NOT NULL,
	"measured_values" jsonb NOT NULL,
	"result" "calibration_result" NOT NULL,
	"performed_at" date NOT NULL,
	"performed_by_user_id" uuid,
	"standard_certificate_number" varchar(120) NOT NULL,
	"standard_certificate_expiry" date NOT NULL,
	"next_due_date" date,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reference_standards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(200) NOT NULL,
	"serial_number" varchar(120),
	"certificate_number" varchar(120) NOT NULL,
	"certificate_expiry" date NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "calibration_records" ADD CONSTRAINT "calibration_records_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calibration_records" ADD CONSTRAINT "calibration_records_work_order_id_work_orders_id_fk" FOREIGN KEY ("work_order_id") REFERENCES "public"."work_orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calibration_records" ADD CONSTRAINT "calibration_records_reference_standard_id_reference_standards_id_fk" FOREIGN KEY ("reference_standard_id") REFERENCES "public"."reference_standards"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calibration_records" ADD CONSTRAINT "calibration_records_performed_by_user_id_users_id_fk" FOREIGN KEY ("performed_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "calibration_records_device_idx" ON "calibration_records" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "calibration_records_next_due_idx" ON "calibration_records" USING btree ("next_due_date");--> statement-breakpoint
CREATE INDEX "calibration_records_wo_idx" ON "calibration_records" USING btree ("work_order_id");--> statement-breakpoint
CREATE INDEX "reference_standards_expiry_idx" ON "reference_standards" USING btree ("certificate_expiry");