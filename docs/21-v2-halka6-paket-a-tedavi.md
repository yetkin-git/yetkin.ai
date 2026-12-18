# V2 Halka 6 — Paket A (Vitrin, Güven ve Dönüşüm Tedavisi): Uygulama Raporu

**Tarih:** 18 Aralık 2026
**Dayanak:** `docs/20-v2-halka6-urun-marka-tespit.md` (T-1, T-3, T-4, T-5)
**Kapsam dışı:** T-2 (`junior.yetkin.ai` subdomain routing + auth cookie) → Paket B.

---

## T-1 — Kalan Metin Temizliği

| Madde | Değişiklik |
|---|---|
| `lib/copy/legal-launch.ts` | `LEGAL_AGE_POLICY_ADULT_BODY` eklendi (18+ beyanı, Junior cümlesiz). `LEGAL_HONESTY_BODY` ve `LEGAL_ABOUT_STORY` artık yetişkin politikasını basıyor → Hakkımızda/İletişim/`/legal` dürüstlük kartı Junior'dan arındı. `LEGAL_AGE_POLICY_BODY` (Junior istisnalı tam metin) yalnız `/legal/mesafeli-satis` ve `/legal/kullanim` sözleşme bölümlerinde kalıyor — oradaki "veli aydınlatması olmadan çocuk profili" yasağı ve istisnası hukuken gerekli; testi de bunu şart koşuyor. |
| `lib/copy/sen-voice/career-coach.ts` | "Akademi sertifikası" → "tarihsel doğrulanmış sertifika" (satır 5 disclaimer + satır 52 emptyBadges). |
| `lib/career/coach-contract.ts` | Aynı sızıntının fallback yüzeyleri de nötrlendi: roadmap ("Akademi'de 8 ders" → "YetkinCV vaka sınavında 70+ puan") ve `fallbackCareerDialogue` gelişim yanıtı. `CAREER_COACH_VERIFIED_SOURCE_KINDS` değişmedi — `ACADEMY_CERTIFICATE` tarihsel doğrulama olarak yaşamaya devam eder. |
| `app/llms.txt/route.ts` | "Kapalı odalar (Akademi, Junior, Freelancer)…" → "Kapalı odalar kamu vitrininde listelenmez." (oda isimleri AI botlarına gitmiyor). |
| `app/sitemap.ts` | `JUNIOR_GUARDIAN_NOTICE_HREF` girdisi ve import'u kaldırıldı; `/legal/junior-veli` ana `yetkin.ai` sitemap'inden çıktı (sayfa hâlâ 200; Paket B'de akıbeti karara bağlanacak). |

## T-3 — Ana Sayfa 3 Kapı

- `lib/copy/sen-voice/public.ts` `PUBLIC_SEN.home.tracks`: 4 kart → **3 kapı**:
  1. **Commerce** — "Pazaryerlerimi yönet" → `/e-ticaret` (trialNote + quickTry korundu)
  2. **Tezgâh** — "Ürünümü Satışa Hazırla" → `/tezgah` (CTA "Tezgâh'ı aç")
  3. **YetkinHibe** — "Hibe Uygunluğumu Kontrol Et" → `/hibe#home-grant`
- "Aday Ele ve Ekibini Kur" (`/kurumsal`) kartı kaldırıldı; Kurumsal üst menü + footer'da duruyor.
- `app/(public)/page.tsx`: ızgara `lg:grid-cols-4` → `lg:grid-cols-3`; `TRACK_TONE_BY_HREF`'ten `/kurumsal` tonu ve `Building2` import'u temizlendi.

## T-4 — Fiyatlandırma CTA Altı Uyarı

- `app/(public)/fiyatlandirma/page.tsx` `PlanCard`: CTA butonlarının hemen altına `TRIAL_RENEWAL_FLOOR_LINE` basılıyor (`data-pricing-renewal-floor={item.id}`). Yalnız aylık e-ticaret `PlanCard`'larında; `VitrineCard`/`CreditPackBlock` değişmedi.

## T-5 — YetkinHibe Güven Alanları

- `components/hibe/os-cockpit.tsx` (Analiz kartı): `row.officialInfoUrl` artık **"Resmî ilan"** bağlantısı olarak basılıyor (Programlar sekmesiyle aynı desen, https kapısı korunuyor).
- `lib/yetkinhibe/public-eligibility.ts`: `PublicGrantEligibility` çıktısına `officialInfoUrl`, `catalogCheckedLabel`, `deadlineLabel` eklendi — `rankGrantProgramFits`'in `best` satırından okunuyor; eşleşme/brief yokluğunda `null`.
- `components/hibe/grant-eligibility-widget.tsx`: anonim sonuç kartında "Yakın program" altına `deadlineLabel` (son başvuru), `catalogCheckedLabel` (son kontrol) ve "Resmî ilan" bağlantısı eklendi. `/api/tezgah/grant/match` yanıtı aynı şemayı taşır (additive, geriye dönük uyumlu).

## Doğrulama Kapıları

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | ✅ temiz |
| `npm run verify:boundaries` | ✅ OK |
| `npx vitest run` | ✅ 487 dosya / 3123 test geçti |

İlgili testler güncellendi: `public-home-cta-surface`, `home-bench-surface`, `sen-axis-surface`, `tezgah/surface`, `e2e/faz1-nav.spec.ts` (4 kart → 3 kapı ve `/kurumsal` kartının kalkması beklentileri).

## Diff özeti

```
app/(public)/fiyatlandirma/page.tsx          |  8 +-   (floor line import + CTA altı)
app/(public)/page.tsx                        | 11 +-   (3'lü ızgara, tone temizliği)
app/llms.txt/route.ts                        |  2 +-   (oda isimleri çıktı)
app/sitemap.ts                               |  6 +-   (junior-veli girdisi çıktı)
components/hibe/grant-eligibility-widget.tsx | 21 +++   (güven alanları render)
components/hibe/os-cockpit.tsx               | 16 ++-  (Resmî ilan linki)
lib/career/coach-contract.ts                 |  6 +-   (fallback metin nötrleşti)
lib/copy/legal-launch.ts                     | 11 +-   (ADULT_BODY ayrımı)
lib/copy/sen-voice/career-coach.ts           |  4 +-   (Akademi → tarihsel sertifika)
lib/copy/sen-voice/public.ts                 | 21 +--   (3 kapı)
lib/yetkinhibe/public-eligibility.ts         | 15 +++   (3 yeni alan)
tests/* (5 dosya)                            | ~30 +-  (beklenti güncellemeleri)
```

## Kalan / notlar

- `sen-voice/profil.ts:96` ("Akademi sertifikası Doğrulanmış Rozete dönüşünce…") ve `sen-voice/assistant.ts` sınav cevaplarındaki "Akademi sertifikası / Ofis eğitimi 8 sesli ders" ifadeleri bu turun listesi dışındaydı; panel/asistan yüzeyi — sonraki temizlik turunda değerlendirilabilir.
- `/legal/junior-veli` sayfası ve `JUNIOR_GUARDIAN_NOTICE_*` sabitleri yerinde duruyor; Paket B'de subdomain kararına bağlanacak.
- `app/career` → `lib/academy/load` bağı (rapor T-1-e) bu turda dokunulmadı; "tarihsel sertifika" akışı olarak korunuyor.
