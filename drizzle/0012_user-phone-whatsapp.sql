-- Add phone / WhatsApp number to users for manual web.whatsapp.com notifications
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "phone" varchar(40);
