# 10. YetkinCV & Kariyer Stüdyosu — Tedavi Raporu

**Proje:** yetkin.ai  
**Aşama:** Tedavi (P0 + seçili P1)  
**Tarih:** 2026-12-13  
**Kaynak tespit:** `docs/10-career-yetkincv-tespit.md`  
**Kapsam:** `/career`, `components/career/**`, `lib/career/**`, `app/api/career/coach`, rehber, fiyat vitrini, HMAC.

Korunan kurallar (değiştirilmedi): SHA-256/HMAC mühür, “puan satılmaz, yayın satılır” (`yetkincv-publication.ts`), `k=5` (`TALENT_DIRECTORY_K_MIN`), KVKK silme (`DELETE /api/career/privacy`), verify kapıları, baraj 70.

---

## 1. P0-1 / P1-5 / P1-7 — Yayın tahsilatı ve paylaşım şeridi `/career` üzerinde

**Sorun:** 70+ sonrası CTA “Kartını Vitrine Taşı” ile boş/k-eşikli dizine gidiyordu. Paylaşım yalnız `/vize/{hash}` yayınlı karttaydı.

**Yapılan:**

| Dosya | Değişiklik |
|---|---|
| `components/career/yetkincv-card.tsx` | 70+ ve yayın yoksa kart içinde `YetkinCvPublicationCta` + `/vize/{hash}` önizleme. Yayınlıysa `ProofShareBar`. Vitrin bağlantısı ikincil; yanında `CAREER_DIRECTORY_LISTING_NOTE`. |
| `components/career/yetkincv-station.tsx` | Katalog tutarı (`publicationAmountMinor`) ve oturum CTA’ya aktarılır. |
| `components/career/merit-seal-band.tsx` | Yayınlı kartta LinkedIn / WhatsApp / kopyala şeridi. Vitrin + k=5 notu. |
| `app/career/page.tsx` | `readYetkinCvPublicationAmount`; `sharePath` yalnız `yetkinCard.published`. |
| `lib/career/talent-directory.ts` | `CAREER_DIRECTORY_LISTING_NOTE`: *“Aynı uzmanlık ve şehir grubunda en az 5 onaylı profil oluştuğunda dizinde listelenir; kişisel doğrulama linkin anında aktiftir”*. |
| `app/(public)/vize/[id]/page.tsx` | `embedStudioActions={false}` — kamu sayfası kendi CTA/şeridini basmaya devam eder (çift şerit yok). |

Paylaşım etiketleri (`CAREER_SEN.publicPage`): LinkedIn'de Paylaş, WhatsApp'ta Gönder, Doğrulama Linkini Kopyala.

Yayın CTA metni (`YETKINCV_PUBLICATION_CTA_LABEL`) ve PayTR akışı değişmedi: rıza, Idempotency-Key, katalog tutarı, puan satılmaz.

---

## 2. P0-4 — Oturumsuz hero

| Alan | Önce | Sonra |
|---|---|---|
| H1 (`publicRoom.title`) | Kariyer | Yapay Zekâ CV Stüdyosu ve Doğrulanmış Yetkinlik Kartı |
| Birincil CTA | Sertifika doğrula → `/vize` | Ücretsiz Yetkinlik Testini Başlat → `/login?next=%2Fcareer%23yetkincv` |
| İkincil CTA | YetkinCV testini aç | Sertifika Doğrula → `/vize` |

Oturumlu oda başlığı `CAREER_SEN.title = "Kariyer"` durur (SEN / nav hizası).

Ton kapısı `mühür*` kökünü yasakladığı için talep edilen “Mühür / Sertifika Doğrula” metni **Sertifika Doğrula** olarak basıldı; hedef yine `/vize`.

---

## 3. P0-3 — Koça YetkinCV mührü

`coachVerifiedBadgeTitles` (`lib/career/coach-contract.ts`): `ACADEMY_CERTIFICATE` **ve** `YETKINCV_SEAL`.

Kullanıldığı yerler: `app/api/career/coach/route.ts`, `app/career/page.tsx` (UI sayacı API ile aynı liste).

`CAREER_COACH_DISCLAIMER` ve boş rozet metni Akademi + 70+ YetkinCV puan kartını birlikte söyler. Gelir/işe yerleşme yasağı ve `scrubCareerCoachText` aynı.

---

## 4. P0-2 / P1-2 — CV editörü ve koç aktarımı

`GET/PUT /api/career/cv` ve `cv-model.ts` sözleşmesi değişmedi; UI eksik alanları doldurdu.

- `components/career/career-cv-editor.tsx`: Deneyim (pozisyon, kurum, dönem, özet), Eğitim (okul, bölüm, yıl), Diller, Portföy bağları.
- `careerCvFromCoachText`: başlıklı koç metninden deneyim/eğitim/dil/bağ/yetkinlik parse eder; başlıksız metin yine yalnız özet kalır (geriye dönük).
- `components/career/ai-career-studio.tsx`: “CV Editörüne Aktar” bu yardımcıyı kullanır; dolu bölümler yazılır, boş bölümlerde kayıtlı satırlar korunur. Ad yoksa aktarım yine reddedilir.

---

## 5. P0-5 / P0-6 / P1-6 — HMAC, rehber, fiyat vitrini

| Madde | Kanıt |
|---|---|
| P0-5 | `resolveCareerSealHmacSecret`: production + Vitest değil + dedicated/JWT yok → `CAREER_SEAL_HMAC_PRODUCTION_MISSING` fırlatır. Lab fallback yalnız non-production / Vitest. |
| P0-6 | Rehber kariyer adım 1 süresi: `8 vaka sorusu · ~15 dk (45 dk süre sınırı)`. |
| P1-6 | `lib/pricing/public-vitrine.ts` kart başlığı: **YetkinCV Doğrulama Kartı Yayını**. Katalog `unitKey` `yetkincv-exam` durur (ödeme rotası / lisans boşluğu). Özet hâlâ sınavın ücretsiz, tutarın yayın olduğunu söyler. |

---

## 6. Doğrulama

| Kapı | Sonuç |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run verify:sen-axis` | OK — 1045 dosya |
| `npm run verify:copy-tone` | OK — 584 dosya, 0 hata |
| `npx vitest run tests/career/` | 28 dosya, 157 test, exit 0 |
| `tests/ui/rehber-workflow-surface.test.ts` | 19 test, exit 0 |
| `tests/tezgah/faz3-gelir.test.ts` | 29 test, exit 0 |
| `tests/ui/treatment-surface.test.ts` | 20 test, exit 0 |

Yeni kilit: `tests/career/yetkincv-studio-tedavi.test.ts`. HMAC production fail-closed: `tests/career/seal-hmac-and-verify.test.ts`. Koç kaynakları: `tests/career/coach.test.ts`. Parse: `tests/career/career-cv-export.test.ts`.

---

## 7. Bilinçli dışarıda bırakılanlar (P1/P2 tespit)

P1-1 dosya yükleme, P1-3 fromOutput→portföy tek onay, P1-4 ATS, P1-8 koç kota sayacı, P2 sekmeli IA / şablonlu ATS PDF bu turda yok. Katalog `yetkincv-exam` kimliği ödeme ve gap taramasına bağlı olduğu için yeniden adlandırılmadı; vitrin başlığı yayın diline çekildi.
