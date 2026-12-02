-- İşveren doğrulama talebi. Rozet hâlâ operatör mührüdür; bu kolon yalnız kuyruğu açar.
-- Sahte ilan yazılmaz. verified_employer_at bu dosyada doldurulmaz.

ALTER TABLE "kurumsal_job_postings"
  ADD COLUMN "verification_requested_at" TIMESTAMP(3);

CREATE INDEX "kurumsal_job_postings_verification_requested_at_idx"
  ON "kurumsal_job_postings"("verification_requested_at");
