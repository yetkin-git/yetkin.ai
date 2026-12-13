# Tezgâh Geri Navigasyon — Tedavi Raporu

**Proje:** yetkin.ai (Rail / Next.js App Router)  
**Aşama:** Tedavi (kod + test + doğrulama)  
**Tarih:** 2026-12-13  
**Kaynak tespit:** [`docs/04-tezgah-geri-navigasyon-tespit.md`](./04-tezgah-geri-navigasyon-tespit.md)  
**Kapsam:** Hub → araç history davranışı; odak kromunda hub dönüşü; dashboard karşılama rol kodu filtresi.

---

## 1. Uygulanan tedaviler

### 1.1 Hibrit history: hub → `push`, odak → `replace`

**Dosya:** `components/tezgah/workbench.tsx` — `selectTool`

| Durum | Önce | Sonra | Etki |
|---|---|---|---|
| Hub (`!focusedEntry`) ilk araç seçimi | `router.replace` | `router.push` | Geçmişte `/tezgah` kalır; Geri / shell `<` hub’a döner |
| Odak içi araç değişimi (`focusedEntry`) | `router.replace` | `router.replace` (aynı) | Geçmiş şişmez; `proposal` → `dukkan` sonrası Geri hâlâ hub’a gider |

```ts
const href = tezgahDeskHref(id, deskTaskId) as Route;
if (focusedEntry) {
  router.replace(href, { scroll: false });
} else {
  router.push(href, { scroll: false });
}
```

`focusedEntry`, `selectTool` bağımlılık listesine eklendi.

**Test mührü:** `tests/tezgah/surface.test.ts` — sabit `router.replace(tezgahDeskHref…)` assertion’ı hibrit `push`/`replace` sözleşmesine güncellendi.

### 1.2 Odak kromunda «← Tüm Araçlar»

**Dosya:** `components/tezgah/focused-chrome.tsx`

Aktif araç etiketinin soluna parametresiz hub bağlantısı eklendi:

- `Link href="/tezgah"`
- Görünen metin: `← Tüm Araçlar`
- `data-tezgah-hub-return` (yüzey testi)
- `aria-label="Tüm Tezgâh araçlarına dön"`

History-back’ten bağımsız, tek tıkla hub’a dönüş yolu.

### 1.3 Dashboard karşılama — rol / sistem kodu filtresi

**Dosya:** `lib/copy/sen-voice/dashboard.ts` — `greetingGivenName`

`UPPER_SNAKE_CASE` veya tamamen büyük harfli rol sabitleri (`SUPER_ADMIN`, `ADMIN`, `USER`) isim sayılmaz → `null` → başlık yalnız **«Hoş Geldin»**.

| `displayName` | Başlık |
|---|---|
| `Ayşe Kaya` | `Hoş Geldin, Ayşe` |
| `SUPER_ADMIN` / `ADMIN` / `USER` | `Hoş Geldin` |
| e-posta / boş | `Hoş Geldin` |

**Test:** `tests/dashboard/citizen-surface.test.ts` — üç rol kodu senaryosu eklendi.

---

## 2. Beklenen kullanıcı akışı (tedavi sonrası)

1. `/dashboard` → `/tezgah` (hub) → araç seç → URL `/tezgah?tool=…`
2. Tarayıcı **Geri** veya shell **`<`** → `/tezgah` hub (artık `/dashboard` değil).
3. Odakta başka araç seç → Geri yine hub.
4. Odakta **← Tüm Araçlar** → doğrudan `/tezgah`.
5. `displayName = SUPER_ADMIN` → «Hoş Geldin» (kod basılmaz).

---

## 3. Doğrulama sonuçları

Tüm komutlar **exit 0**:

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | OK |
| `npm run verify:sen-axis` | OK — 1041 dosya |
| `npm run verify:copy-tone` | OK — 580 dosya, 0 hata |
| `npx vitest run tests/tezgah/surface.test.ts tests/dashboard/citizen-surface.test.ts` | OK — 2 dosya, 16 test |

---

## 4. Değişen dosyalar

| Dosya | Değişiklik |
|---|---|
| `components/tezgah/workbench.tsx` | Hibrit `push` / `replace` |
| `components/tezgah/focused-chrome.tsx` | Hub dönüş `Link` |
| `lib/copy/sen-voice/dashboard.ts` | Rol kodu filtresi |
| `tests/tezgah/surface.test.ts` | History + hub link mühürleri |
| `tests/dashboard/citizen-surface.test.ts` | Rol kodu karşılama testleri |
| `docs/04-tezgah-geri-navigasyon-tedavi.md` | Bu rapor |

---

**Sonuç:** Tespit raporundaki üç kök bulgu (replace ile hub kaybı, hub Link yokluğu, rol kodunun isim basılması) tedavi edildi; doğrulama kapıları yeşil.
