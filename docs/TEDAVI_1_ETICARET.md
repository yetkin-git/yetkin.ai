# Tedavi 1 — E-Ticaret paneli MRP bütünlüğü

- **Tarih:** 2 Aralık 2026
- **Kaynak:** `docs/TESHIS_1_ETICARET.md`
- **Kapsam:** Bu turda istenen P0 ve P1 paketleri. P1-05, P1-07, P1-15…P1-18 ve P2 maddeleri bu turda yok.

## 1. Veri ve akış

| ID | Ne değişti |
|---|---|
| P0-01 | `ProductCardStudio` kaydı `amountMinor` gönderir; boş veya bozuk fiyatla havuza yazılmaz. `importPoolProduct` fiyatı ürün kartına ve ilk varyanta yazar. |
| P0-02 | Kanal bağlama gövdesi seçili `storeId` taşır. Sunucu bu mağazayı sahibine doğrular ve bağlantıyı oraya yazar. `storeId` yoksa eski havuz yolu durur (doğrudan API çağrıları). |
| P0-03 | Sekmeler: **Siparişler & Gelen Kutusu** ve **Kargo Masası**. Gelen kutu, seçili mağazanın kargo siparişlerini de listeler; aynı dış sipariş numarası iki kez basılmaz. |
| P0-10 | Havuz satırında **Düzenle** → `/magazam/[storeId]/urunler/[productId]`. Kâr panelindeki “fiyatı yok” uyarısı aynı adrese gider. |

## 2. Dürüstlük ve dil

| ID | Ne değişti |
|---|---|
| P0-06 | Buton **Stok bildir (onay bekler)**. Satırda onay bekleyen adet ve **Onayla** görünür. |
| P0-07 | Pazaryeri takip mesajı: “Takip kodu kaydedildi. Pazaryerine bildirim ayrıca gönderilir.” |
| P1-06 | Kargo masasında **Teslim edildi** (kargoya verilmiş sipariş) ve **İptal et** (yeni veya hazır sipariş). Teslim ve iptal sütunları da listelenir. |
| P0-08 | “Kokpit” → “Panel”, “Kanalları şimdi güncelle”, “kritik seviye”, “Bağlantı hatası”. Üretim simülasyon düğmeleri arayüzden kalktı. |
| P0-09 | Kâr panelinde SAFE/THIN/LOSS, PROPOSED/ACCEPTED/DISMISSED ve REPRICE/BUNDLE/RESTOCK Türkçe etiketle basılır. |

## 3. Akış ve köprüler

| ID | Ne değişti |
|---|---|
| P1-01 | Üstte 4 adım: Ürün Ekle (Fiyat & Stok) → Kanal Bağla → Sipariş & Kargo → Kârını Gör. Adım, mağazanın fiyat, kanal, sipariş ve maliyet kaydına göre dolar. Dört metrik kartı ilgili sekmeyi açar. |
| P1-02 | Köprü şeridine **Ürün metnini Tezgâh'ta üret**. |
| P1-03 | Kanal kartından `/magazam/[storeId]/kanallar` eşleştirme bağlantısı. |
| P1-04 | Her kanal kartında “API bilgilerini nereden alırım?” |
| P1-13 | Kurumsal köprüsü `?kaynak=e-ticaret` taşır. |
| P1-14 | Uzman görevi yanıtındaki `href` ile **Çalışma odasında aç →**. |

## 4. Kâr paneli

| ID | Ne değişti |
|---|---|
| P1-08 | Kâr sekmesinin üstünde toplu maliyet girişi; dosya alanı `#toplu-maliyet` altında **Toplu maliyet yükle**. |
| P1-09 | Panel açılınca özet, paket ve kampanya okunur. Dört “getir” düğmesi tek **Bugünü yenile** oldu; bu düğme fırsat radarını da tarar. |
| P1-10 | **Dönem Kâr Özeti**: gerçekleşen ciro, komisyon, kargo ve net kâr (`summarizeRealizedSales`). |

## 5. Rehber

| ID | Ne değişti |
|---|---|
| P0-04 / P1-12 | Modül adı **E-Ticaret**. Kapsam dört pazaryeri ve kendi web sitesi. Süre **≈ 15 dk** (3+4+4+4). “Mağaza ekle”, “Otomasyonu ayarla” ve marka dili vaadi yok. |
| P0-05 | Adım adresleri `?sekme=havuz`, `kanallar`, `siparis`, `buyume`. |
| P1-11 | Adım 1 yalnız açık lisans veya deneme. Adım 2 yalnız `CONNECTED` kanal. Mağaza kaydı tek başına adımı kapatmaz. |

## 6. Doğrulama

Komutlar tedavi sonunda 0 hata ile geçti: `npx tsc --noEmit`, `npx eslint .`, `npx vitest run` (444 dosya, 2773 test), `npm run verify:api-auth -- --check` (188 rota).
