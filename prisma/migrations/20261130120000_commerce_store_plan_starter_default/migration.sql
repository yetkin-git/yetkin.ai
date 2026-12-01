-- Gelir sızıntısı (B1/H1) — yeni mağaza STARTER doğar.
--
-- Önce: `commerce_stores.plan_code` varsayılanı 'GROWTH' idi ve plan kapısı
-- (`lib/commerce/plan-guard.ts`) yalnız bu kodu okuyordu. Ödeme yapmamış her mağaza
-- rekabet motoru, set mimarı, kampanya ve radarı bedava alıyordu.
--
-- Sonra: DB varsayılanı 'STARTER'. Plan yalnız PayTR `CLEARED` ödeme/deneme
-- köprüsüyle yükselir (`stampStorePlan`).
--
-- Mevcut satırlar **değiştirilmez**: geçmişte açılmış mağazaların yükseltmesi bu
-- göçün işi değildir. Yalnız `DEFAULT` ifadesi döner; mevcut veri korunur.

ALTER TABLE "commerce_stores"
  ALTER COLUMN "plan_code" SET DEFAULT 'STARTER';
