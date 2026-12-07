-- Phase 2: Field Engineering & ISO 13485 Compliance
ALTER TABLE "work_orders"
  ADD COLUMN IF NOT EXISTS "failure_code" varchar(60),
  ADD COLUMN IF NOT EXISTS "action_code" varchar(60),
  ADD COLUMN IF NOT EXISTS "customer_signer_name" varchar(120),
  ADD COLUMN IF NOT EXISTS "customer_signature_data" text,
  ADD COLUMN IF NOT EXISTS "customer_signed_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "est_performed" boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "est_result" varchar(20),
  ADD COLUMN IF NOT EXISTS "est_earth_resistance_ohm" numeric(8, 3),
  ADD COLUMN IF NOT EXISTS "est_leakage_current_ua" numeric(8, 2);

ALTER TABLE "calibration_records"
  ADD COLUMN IF NOT EXISTS "ambient_temp_c" numeric(5, 2),
  ADD COLUMN IF NOT EXISTS "relative_humidity_pct" numeric(5, 2);

ALTER TABLE "stock_movements"
  ADD COLUMN IF NOT EXISTS "lot_number" varchar(80),
  ADD COLUMN IF NOT EXISTS "expiry_date" date;
