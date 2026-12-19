-- Kurulum sihirbazı acil freni: PAUSED durumda kimlik mühürleri korunur,
-- giden stok/fiyat itmesi kanal kapısından geçmez.
ALTER TYPE "SalesChannelStatus" ADD VALUE IF NOT EXISTS 'PAUSED';
