-- Otomatik yenileme onay kanıtı (P0-03 / TEDAVI §7).
--
-- Önce: yenileme onayı yalnız istek anında doğrulanıyor, sipariş ve abonelik
-- satırında durmuyordu. Uyuşmazlıkta yenileme tikinin kendisi gösterilemiyordu.
--
-- Sonra: `payment_orders` bu kasadaki onayı ve zamanını taşır.
-- `commerce_subscriptions` ilk kayda geçen onayı taşır.
--
-- Geriye dönük politika: mevcut satırlar false ve NULL kalır. true geriye
-- yazılmaz. Kanıt ancak accepted = true ve consent_at doluysa okunur.
-- false + NULL "kullanıcı reddetti" değildir; yenileme çekicisi bu kolona bakmaz.

ALTER TABLE "payment_orders"
  ADD COLUMN "auto_renewal_accepted" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "auto_renewal_consent_at" TIMESTAMP(3);

ALTER TABLE "commerce_subscriptions"
  ADD COLUMN "auto_renewal_accepted" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "auto_renewal_consent_at" TIMESTAMP(3);
