# 3. Tezgâh — Web Site Oluşturucu (`dukkan`) — Tedavi Raporu

**Proje:** yetkin.ai  
**Aşama:** Tedavi  
**Tarih:** 2026-12-13  
**Kaynak tespit:** `docs/07-tezgah-dukkan-tespit.md`  
**Kapsam:** D5, D8, D3, D1, D6 (P0/P1). XSS/sandbox, `inspectDukkanSeals`, hosting/PayTR ve verify kapıları korundu.

---

## 1. Ücretsiz «aha» anı (D5)

| Değişiklik | Kanıt |
|---|---|
| Varsayılan seviye `basit` | `DUKKAN_DEFAULT_LEVEL` — `lib/tezgah/dukkan/copy.ts` |
| «Örnekle doldur» `basit` | `lib/tezgah/examples.ts` |
| Form ilk boyama | `workbench.tsx` boş `level` → `DUKKAN_DEFAULT_LEVEL` |
| Filigranlı önizleme tüm seviyelerde ücretsiz | `generateDukkanPage`: `delivery !== "download"` iken `openTemplateGate` çağrılmaz |
| Ücretli kapı | Yalnız `delivery: "download"` (istemci indirme düğmesi). Temiz HTML/ZIP ve yayın hâlâ hak/kredi veya Pro ister |

Katalog cümlesi ve `TEZGAH_TEMPLATE_PAID_LEVEL_MESSAGE` «filigranlı önizleme ücretsiz / HTML/ZIP satın almayla» hizasına çekildi. PayTR abonelik ve `HostedSite` akışı değişmedi.

---

## 2. Birincil CTA: Yayına Al (D8)

`components/tezgah/dukkan-preview.tsx` ana aksiyon barı:

1. **Bu Siteyi Yayına Al** (`/tezgah/sitelerim`, `data-dukkan-publish`, primary) — mevcut taslak taşıma.
2. HTML/ZIP indirme (ikincil).
3. Reklam paketi ve e-ticaret (outline, ikincil).

Tam ekran çubuğu aynı yayına-al metnini taşır.

---

## 3. tetkik → dukkan handoff (D3)

`onRebuild` artık:

- `services` alanına kontrol etiketi yazmaz («Mobil Uyumlu» vb. 3–5 satır kuralını kırmaz).
- `businessName` doldurur, seviyeyi `basit` seçer.
- Taranan metinde TR cep varsa `tetkikExtractWhatsapp` ile WhatsApp alanına yazar (`lib/tezgah/tetkik/handoff.ts`).
- Analiz özeti yalnız `data-tetkik-handoff` bandındadır; bant «AI ile Alanları Doldur»u öne çıkarır, düğme handoff’ta primary olur.

---

## 4. Form sürtünmesi (D1)

- Amber **«Seçim gerekli»** yalnız `touched` (blur) veya gönder denemesinde (`fieldTouched`).
- İlk açılışta 7 boş zorunlu alan rozetsizdir; dolu geçerli alan «✓ Geçerli» kalır.
- Paket / SSS / yorum: `describeDukkanPackagesIssue` / `Faq` / `Reviews` satır numaralı Türkçe uyarı.
- Sunucu 400: `formatDukkanGenerateError` aynı satır mesajını döner; genel «Alanları kısa ve net doldur.» borulu alanda kullanılmaz.

---

## 5. Vitrin görsel sistemi (D6)

`BASE_CSS` / `PRO_CSS` (`lib/tezgah/dukkan/render.ts`):

- Konteyner `max-width: 68rem`
- Görselsiz hero: sektör paletine bağlı radial/linear gradient + kicker rozeti
- `clamp()` başlık ölçeği, kart gölgesi ve 1rem köşe
- Yapışkan `.wa-fab` (mobilde dock üstü, masaüstünde sağ alt); `wa.me` + `tel:` mühürleri durur

`inspectDukkanSeals` (viewport, XSS/script/event yasağı, WhatsApp+telefon, H1/H2) ve iframe sandbox değişmedi. Çalışan `<script>` yok; kurumsal JSON-LD hâlâ `application/ld+json`.

---

## 6. Bilinçli olarak bu turda yapılmayanlar

Tespit P2: yayın 4 adım birleştirme, iframe yerine HTML stream, seviye/barındırma isim ayrımı, kamu tetkik query prefill (D4). Hosting/PayTR sözleşmesi korunmak için dokunulmadı.

---

## 7. Doğrulama

Aşağıdaki kapılar tedavi sonrası çalıştırıldı; hepsi **exit 0**:

1. `npx tsc --noEmit` — exit 0
2. `npm run verify:sen-axis` — OK (1043 dosya)
3. `npm run verify:copy-tone` — OK (582 dosya, 0 hata)
4. `npx vitest run tests/tezgah/` — 49 dosya, **348 test geçti**
