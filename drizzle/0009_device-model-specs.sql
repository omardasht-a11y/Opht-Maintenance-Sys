ALTER TABLE "device_models" ADD COLUMN IF NOT EXISTS "gmdn_code" varchar(40);--> statement-breakpoint
ALTER TABLE "device_models" ADD COLUMN IF NOT EXISTS "default_risk_class" "device_risk_class";--> statement-breakpoint
ALTER TABLE "device_models" ADD COLUMN IF NOT EXISTS "recommended_pm_interval_days" integer;--> statement-breakpoint
ALTER TABLE "device_models" ADD COLUMN IF NOT EXISTS "calibration_interval_days" integer;--> statement-breakpoint
ALTER TABLE "device_models" ADD COLUMN IF NOT EXISTS "electrical_safety_standard" varchar(80);--> statement-breakpoint
ALTER TABLE "device_models" ADD COLUMN IF NOT EXISTS "expected_lifespan_years" integer;
