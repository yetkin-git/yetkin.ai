-- T2 gelen kutu: gönderim kilidi.
-- `SENDING` ara durumu, iki eşzamanlı "onayla ve gönder" tıklamasında platforma
-- yalnız bir yazma çağrısı çıkmasını sağlar. Aynı transaction'da yeni enum değeri
-- kullanılamaz; tip önce genişletilir.

ALTER TYPE "SocialInboundStatus" ADD VALUE IF NOT EXISTS 'SENDING';
