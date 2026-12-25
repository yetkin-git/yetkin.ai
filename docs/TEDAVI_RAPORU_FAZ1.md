# TEDAVİ RAPORU — FAZ 1

Kaynak: `docs/TESPIT_RAPORU_FAZ1.md` (P1 + düşük riskli P2/P3 maddeleri).
Tarih: 2026-12-24 · Ortam: Next.js 16.3.1 (Turbopack), `next dev` @ localhost:3000.

---

## 1. [P1] 45 Editoryal Sayfaya `og:image` — Durum: Tamamlandı

- **Değiştirilen Dosyalar:**
  - `app/(public)/sozluk/[terim]/page.tsx`
  - `app/(public)/rehber/[slug]/page.tsx`
- **Yapılan Değişiklik:** `pageMetadata` çağrılarına `image: DEFAULT_OG_IMAGE`
  (`/opengraph-image`, `lib/copy/seo.ts` sabiti) eklendi; import satırı
  `DEFAULT_OG_IMAGE, pageMetadata` olarak güncellendi. Bulunamayan-kayıt
  metadata kollarına da aynı görsel eklendi (noindex, tutarlılık için).
- **Doğrulama Kanıtı:**

  ```
  $ curl -s http://localhost:3000/sozluk/muhur | grep -o 'property="og:image"[^>]*\|name="twitter:image"[^>]*\|<title>[^<]*</title>'
  <title>Belge nedir? · yetkin.ai</title>
  property="og:image" content="https://yetkin.ai/opengraph-image"/
  name="twitter:image" content="https://yetkin.ai/opengraph-image"/

  $ curl -s http://localhost:3000/rehber/trendyol-urun-aciklamasi | grep -o 'property="og:image"[^>]*\|name="twitter:image"[^>]*\|<title>[^<]*</title>'
  <title>Trendyol ürün açıklaması optimizasyonu · yetkin.ai</title>
  property="og:image" content="https://yetkin.ai/opengraph-image"/
  name="twitter:image" content="https://yetkin.ai/opengraph-image"/
  ```

  45 sayfanın tamamı (30 sözlük + 15 rehber) aynı `generateMetadata` kolundan
  geçtiği için tek noktadan doğrulandı; ayrıca 30/30 sözlük ve 15/15 rehber
  slug'ının HTTP 200 döndüğü toplu `curl` döngüsüyle ölçüldü.

---

## 2. [P1] Soft-404 Kapısı (`/sozluk/*`, `/rehber/*`, `/tetkik/*`) — Durum: Tamamlandı

- **Değiştirilen Dosyalar:**
  - `lib/academy/public-surface-gate.ts` (biçim + slug kapısı)
  - `lib/tezgah/tetkik/public-report-edge-gate.ts` (**yeni** — varlık kapısı)
  - `proxy.ts` (async varlık kapısı çağrısı)
  - `tests/kernel/soft-404-gate.test.ts` (yeni test bloğu)
- **Yapılan Değişiklik:**
  - `missingPublicSurfacePath`'e üç desen eklendi:
    - `/sozluk/<slug>` → `GLOSSARY_TERMS` slug kümesinde değilse 404
      (`generateStaticParams` ile aynı SSOT: `lib/copy/glossary`).
    - `/rehber/<slug>` → `PUBLIC_GUIDES` slug kümesinde değilse 404
      (`lib/copy/guides`).
    - `/tetkik/<id>` → 22 karakterlik rapor kimliği deseni
      (`HASH_PATTERN` ile aynı) değilse 404; çok segmentli yollar da düşer.
  - Biçimi geçerli ama `tetkik_reports` tablosunda olmayan id için
    `resolvePublicTetkikEdgeVerdict` eklendi (`ilan/[slug]` ve `vize/[id]`
    deseniyle birebir aynı fail-open sözleşmesi: DB hatasında `unknown` →
    sayfaya düşer). `proxy.ts`'te `/ilan` varlık kapısından sonra,
    `renderNotFoundHtml()` + `x-robots-tag: noindex` ile gerçek 404 basar.
- **Doğrulama Kanıtı (canlı, `next dev`):**

  ```
  /sozluk/muhur                        → 200
  /sozluk/vize                         → 200
  /sozluk/olmayan-terim                → 404
  /rehber/trendyol-urun-aciklamasi     → 200
  /rehber/olmayan-rehber               → 404
  /tetkik/kisa                         → 404        (biçim kapısı)
  /tetkik/<22 karakter, kayıtsız id>   → 404        (DB varlık kapısı)
  /tetkik                              → 200        (hub)
  /sozluk, /rehber                     → 200        (hub)
  30/30 sozluk slug → 200 · 15/15 rehber slug → 200
  ```

  Test: `npx vitest run tests/kernel/soft-404-gate.test.ts` → **8/8 PASS**
  (yeni blok: slug geçerliliği, biçim kapısı, kenar 404/200 sözleşmesi).

---

## 3. [P1] Ana Sayfa Sosyal Kanıt / Güven Şeridi Fallback'i — Durum: Tamamlandı

- **Değiştirilen Dosyalar:**
  - `lib/pricing/home-trust-badges.ts`
  - `components/public/home-social-proof-strip.tsx`
- **Yapılan Değişiklik:**
  - `HOME_PROOF_FALLBACK_LINES` eklendi — sayaç eşiği altında basılan dört
    doğrulanabilir satır. Sayılar koddan türetilir, elle yazılmaz:
    - `4 pazaryeri entegrasyonu` → `HOME_CHANNEL_BADGES.length` + kanal adları
      (`COMMERCE_CHANNELS` SSOT'u).
    - `4 ücretsiz açık araç` → `PAGE_SEO` üzerinden `tetkik`,
      `pazaryeri-kar-hesaplama`, `sanal-pos-komisyon-hesaplama`,
      `kargo-desi-hesaplama` rotalarının sayısı.
    - `PayTR 3D Secure ve e-Arşiv fatura` → mevcut yasal-hizalı rozet metni.
    - `KVKK aydınlatma metni yayında` → yerli altyapı gerçekleri.
  - `lines.length === 0` iken şerit gizlenmek yerine
    `data-home-proof-fallback` bölümü basılır ("Doğrulanabilir ürün gerçekleri").
    `lines.length > 0` iken dinamik "Platformda sayılan kanıtlar" şeridi aynen
    devrededir. Uydurma kullanıcı sayısı/referans eklenmedi.
- **Doğrulama Kanıtı:**

  ```
  $ curl -s http://localhost:3000/ | grep -o 'data-home-proof-fallback\|data-home-social-proof\|data-home-trust-strip' | sort -u
  data-home-proof-fallback
  data-home-trust-strip
  ```

  (Yerel `.env.local` DB'si sayaç eşiğinin altında olduğundan fallback kolu
  canlı HTML'de doğrulandı; `data-home-social-proof` kolu mevcut testlerle
  korunuyor.)

  Test: `tests/ui/pricing-proof-surface.test.ts` → **12/12 PASS**
  ("sahte veri yasağı" sözleşmesi bozulmadı; `data-home-social-proof` ve
  `lines.length > 0` kaynakta duruyor).

---

## 4. [P2] Sözlük `<title>` İyileştirmesi — Durum: Tamamlandı

- **Değiştirilen Dosyalar:**
  - `app/(public)/sozluk/[terim]/page.tsx`
- **Yapılan Değişiklik:** `generateMetadata`'da `title: term.term` yerine
  `title: \`${term.term} nedir?\`` — arama niyeti kalıbı. Marka soneki
  `TITLE_TEMPLATE` (`%s · yetkin.ai`) ile eklenir; slug'lara
  (`muhur`, `vize` vb.) dokunulmadı.
- **Doğrulama Kanıtı:**

  ```
  <title>Belge nedir? · yetkin.ai</title>
  ```

  (Önceki: `Belge · yetkin.ai`.) En uzun terim adlarında bile
  `… nedir? · yetkin.ai` ≈ 55 karakterin altında kalır; slug'lar ve
  `generateStaticParams` değişmedi.

---

## 5. [P3] Temizlik ve Erişilebilirlik — Durum: Tamamlandı

- **Değiştirilen Dosyalar:**
  - `nul` (silindi — kök dizindeki 49 baytlık aygıt-adı artefaktı)
  - `.gitignore` (değişiklik gerekmedi — `nul` satırı zaten mevcuttu)
  - `components/public/public-top-bar.tsx`
  - `tests/ui/public-home-cta-surface.test.ts`
  - `tests/e2e/faz1-nav.spec.ts`
- **Yapılan Değişiklik:**
  - `D:\yetkin.ai\nul` silindi (`rm -f ./nul`); `.gitignore` 6. satırında
    `nul` kuralı zaten vardı, ek gerekmedi. Dosya git'te takip edilmiyordu.
  - `PublicTopBar`'daki logo + ayrı "Anasayfa" çift `/` bağlantısından
    ayrı olanı kaldırıldı; `IconHome` ve `ON_PANEL_NAV_LABEL` importları
    temizlendi, doc-block güncellendi. Logo bloğu (`aria-label="yetkin.ai
    ana sayfa"`) `/` adresine gitmeye devam eder.
  - Davranışı sabitleyen iki test yeni karara güncellendi:
    - `public-home-cta-surface.test.ts`: `data-public-home-link` /
      `{ON_PANEL_NAV_LABEL}` beklentileri `not.toContain`'e çevrildi.
    - `faz1-nav.spec.ts`: "Anasayfa" link beklentisi logo linkinin
      erişilebilir adına (`yetkin.ai ana sayfa`) çevrildi.
- **Doğrulama Kanıtı:**

  ```
  $ ls nul → No such file or directory
  $ curl -s http://localhost:3000/fiyatlandirma | grep -c "data-public-home-link" → 0
  $ curl -s http://localhost:3000/fiyatlandirma | grep -o 'aria-label="yetkin.ai ana sayfa"' → eşleşti
  ```

---

## Genel Doğrulama Özeti

| Kontrol | Sonuç |
|---|---|
| `npx tsc --noEmit` | PASS (0 hata) |
| `npx vitest run` (hedefli: soft-404-gate, pricing-proof-surface, public-home-cta-surface, phase3, seo-surface) | 49/49 PASS |
| `npx vitest run tests/ui` (tam klasör) | 171/171 PASS |
| `npm run verify:boundaries` | PASS |
| `npm run verify:api-auth -- --check` | PASS (225 route) |
| `npm run verify:copy-tone` | PASS (597 dosya) |
| `npm run verify:sen-axis` | PASS (1060 dosya) |
| Canlı curl: og:image/twitter:image | Her iki şablonda basılıyor |
| Canlı curl: soft-404 (5 senaryo) | Hepsi gerçek 404; 45 editöryal sayfa 200 |
| Canlı curl: ana sayfa fallback şeridi | `data-home-proof-fallback` basılıyor |

## Notlar / Kalan Sınırlar

- `/tetkik/<biçimi geçerli id>` için kenar DB varlık sorgusu yapar; DB
  okunamazsa fail-open ile sayfaya düşer (`ilan`/`vize` kapılarıyla aynı
  sözleşme). `payloadJson` bozuk ama satırı var olan uçurum kayıt durumunda
  kenar `pass` döner, sayfa `notFound()` basar — gövde doğru, kod 200 kalır
  (vize kapısının "kalan sınır" notuyla aynı kabul).
- Sözlük slug 301 planı (örn. `muhur` → anlamlı slug) bu fazın kapsamı
  dışındadır; slug'lara dokunulmadı.
- `docs/` altındaki eski rapor silmeleri (`D` kayıtları) bu çalışmadan
  önce çalışma ağacında mevcuttu; bu tıbbın parçası değildir.
