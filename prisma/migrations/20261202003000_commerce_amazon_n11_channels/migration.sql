-- Amazon ve N11 pazaryeri kasası.
-- CommerceChannel ve kargo kanalına AMAZON / N11 eklenir.
-- Yenileme jetonu düz yazılmaz. Mühür ccred1:, AAD refreshToken:storeId:AMAZON.
-- marketplace_id gizli değildir. Türkiye değeri uygulama katmanındadır.
-- Yeni enum değeri bu dosyada satır yazmaz.

ALTER TYPE "CommerceChannel" ADD VALUE IF NOT EXISTS 'AMAZON';
ALTER TYPE "CommerceChannel" ADD VALUE IF NOT EXISTS 'N11';

ALTER TYPE "CommerceFulfillmentChannel" ADD VALUE IF NOT EXISTS 'AMAZON';
ALTER TYPE "CommerceFulfillmentChannel" ADD VALUE IF NOT EXISTS 'N11';

ALTER TABLE "commerce_marketplace_credentials"
  ADD COLUMN IF NOT EXISTS "refresh_token_seal" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "marketplace_id" VARCHAR(20) NOT NULL DEFAULT '';
