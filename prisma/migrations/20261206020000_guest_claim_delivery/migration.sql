ALTER TABLE "payment_orders"
  ADD COLUMN "claim_delivered_at" TIMESTAMP(3),
  ADD COLUMN "claim_mail_sent_at" TIMESTAMP(3),
  ADD COLUMN "claim_mail_lease_until" TIMESTAMP(3);
