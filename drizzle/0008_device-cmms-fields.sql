DO $$ BEGIN
  CREATE TYPE "public"."device_risk_class" AS ENUM('class_i', 'class_iia', 'class_iib', 'class_iii');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."device_ownership" AS ENUM('owned', 'leased', 'rented', 'demo_loan');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "asset_tag" varchar(80);--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "udi" varchar(120);--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "software_version" varchar(80);--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "department" varchar(120);--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "room_location" varchar(120);--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "risk_class" "device_risk_class";--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "ownership_type" "device_ownership";--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "supplier_vendor" varchar(160);--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "purchase_date" date;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "end_of_support_date" date;
