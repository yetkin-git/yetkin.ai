-- Sosyal kuyruk: yayın ara durumu + X kısmi yayın.
-- Aynı transaction'da yeni enum değeri kullanılamaz; yalnız tip genişletilir.

ALTER TYPE "SocialPostStatus" ADD VALUE IF NOT EXISTS 'PUBLISHING';
ALTER TYPE "SocialPostStatus" ADD VALUE IF NOT EXISTS 'PARTIAL';
