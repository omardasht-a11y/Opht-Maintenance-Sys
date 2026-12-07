-- Phase 3: Commercial, SLA & Executive Analytics
ALTER TABLE "contracts"
  ADD COLUMN IF NOT EXISTS "coverage_tier" varchar(40) NOT NULL DEFAULT 'pm_only',
  ADD COLUMN IF NOT EXISTS "sla_response_hours" integer NOT NULL DEFAULT 24,
  ADD COLUMN IF NOT EXISTS "sla_resolution_hours" integer NOT NULL DEFAULT 72;

ALTER TABLE "device_models"
  ADD COLUMN IF NOT EXISTS "operator_manual_url" text,
  ADD COLUMN IF NOT EXISTS "service_manual_url" text;

CREATE TABLE IF NOT EXISTS "invoice_payments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "invoice_id" uuid NOT NULL REFERENCES "invoices"("id") ON DELETE CASCADE,
  "amount_usd" numeric(12, 2) NOT NULL,
  "method" varchar(40) NOT NULL DEFAULT 'bank_transfer',
  "reference" varchar(120),
  "paid_on" date NOT NULL,
  "note" text,
  "recorded_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "invoice_payments_invoice_idx" ON "invoice_payments" ("invoice_id");

CREATE TABLE IF NOT EXISTS "repair_quotes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "number" varchar(30) NOT NULL UNIQUE,
  "client_id" uuid NOT NULL REFERENCES "clients"("id") ON DELETE RESTRICT,
  "device_id" uuid NOT NULL REFERENCES "devices"("id") ON DELETE RESTRICT,
  "work_order_id" uuid REFERENCES "work_orders"("id") ON DELETE SET NULL,
  "title" varchar(200) NOT NULL,
  "items" jsonb NOT NULL,
  "subtotal_usd" numeric(12, 2) NOT NULL DEFAULT '0',
  "tax_rate_percent" numeric(5, 2) NOT NULL DEFAULT '0',
  "tax_usd" numeric(12, 2) NOT NULL DEFAULT '0',
  "total_usd" numeric(12, 2) NOT NULL DEFAULT '0',
  "status" varchar(20) NOT NULL DEFAULT 'sent',
  "valid_until" date,
  "notes" text,
  "client_decision_note" text,
  "decided_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "decided_at" timestamp with time zone,
  "created_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "repair_quotes_client_idx" ON "repair_quotes" ("client_id");
CREATE INDEX IF NOT EXISTS "repair_quotes_status_idx" ON "repair_quotes" ("status");

CREATE TABLE IF NOT EXISTS "device_model_parts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "model_id" uuid NOT NULL REFERENCES "device_models"("id") ON DELETE CASCADE,
  "part_id" uuid NOT NULL REFERENCES "parts"("id") ON DELETE CASCADE,
  "note" varchar(200),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "device_model_parts_unique" UNIQUE ("model_id", "part_id")
);
CREATE INDEX IF NOT EXISTS "device_model_parts_model_idx" ON "device_model_parts" ("model_id");
