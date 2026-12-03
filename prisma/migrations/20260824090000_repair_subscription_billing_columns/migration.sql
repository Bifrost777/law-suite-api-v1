-- Repair migration: the migration ledger reports these fields as applied,
-- but at least Subscription.amount is missing from the live database.
ALTER TABLE "Subscription"
  ADD COLUMN IF NOT EXISTS "amount" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "taxRate" DECIMAL(5, 2),
  ADD COLUMN IF NOT EXISTS "taxAmount" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "totalAmount" DECIMAL(12, 2);
