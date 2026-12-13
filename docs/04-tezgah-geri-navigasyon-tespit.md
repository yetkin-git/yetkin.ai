# Tezgâh Geri Navigasyon — Tespit Raporu

**Proje:** yetkin.ai (Rail / Next.js App Router)  
**Aşama:** Tespit (kod değişikliği yok)  
**Tarih:** 2026-12-13  
**Kapsam:** `/tezgah` → `?tool=…` geçişinde tarayıcı / shell geri tuşunun `/dashboard`'a düşmesi; odak kromunda hub dönüşü; dashboard karşılama başlığı.  
**Yöntem:** Yalnız canlı ürün kaynakları (`app/`, `components/`, `lib/`). Tedavi önerisi bu dosyada uygulanmaz.

---

## 0. Kullanıcı akışı (raporlanan)

1. Kullanıcı `/tezgah` (parametresiz hub) üzerindedir.
2. Bir araç seçilir (ör. proposal) → URL `/tezgah?tool=proposal` olur.
3. Tarayıcı **Geri** veya shell üst bar **`<`** basılır.
4. Beklenen: `/tezgah` hub. Gözlenen: `/dashboard`.

---

## 1. Tezgâh URL / Query Değişimi (`?tool=…`)

### 1.1 Karar: `router.replace` — `push` ve `history.replaceState` değil

Araç seçimi tek kapıdan geçer: `TezgahWorkbench` içindeki `selectTool`.

```1365:1376:components/tezgah/workbench.tsx
  const selectTool = useCallback(
    (id: TezgahToolId, options?: { keepHandoff?: boolean }) => {
      if (!options?.keepHandoff) {
        setHandoff(null);
      }
      pendingTool.current = id;
      setToolId(id);
      resetDeliverable();
      router.replace(tezgahDeskHref(id, deskTaskId) as Route, { scroll: false });
    },
    [deskTaskId, resetDeliverable, router, setHandoff],
  );
```

| Mekanizma | Kullanılıyor mu? | Yer |
|---|---|---|
| `router.replace(...)` | **Evet — araç seçiminde** | `workbench.tsx` ~1373 |
| `router.push(...)` | Hayır (araç URL’i için) | — |
| `window.history.replaceState` | Hayır (workbench araç seçiminde) | Shell nav-history yalnızca kendi damgası için `replaceState` sarar (`nav-history-controls.tsx` 157–165); Tezgâh sorgu yazımını başlatmaz |

Üretilen adres her zaman `?tool=` taşır:

```793:812:lib/tezgah/catalog.ts
/** Vitrin ve sekme adresi. Yalnız katalog kimliği. */
export function tezgahToolHref(id: TezgahToolId): string {
  return `${TEZGAH_PATH}?tool=${id}`;
}
// ...
export function tezgahDeskHref(id: TezgahToolId, deskTaskId: string): string {
  const href = tezgahToolHref(id);
  // ...
}
```

Hub / odak ayrımı sorgu varlığına bağlıdır (`tool` doluysa odak):

```1031:1034:components/tezgah/workbench.tsx
  const searchParams = useSearchParams();
  const toolParam = searchParams.get("tool");
  /** Doğrudan `?tool=` girişi: hero + açık mera yerine kompakt şerit. Hub parametresiz kalır. */
  const focusedEntry = Boolean(toolParam?.trim());
```

`app/tezgah/page.tsx` aynı bayrağı sunucu tarafında okur; hero’yu gizler. Sayfa **istemci navigasyonu yazmaz** — yalnız taşınmış OS araçları için `redirect(moved)` (satır 25–28) ve `focusedToolEntry` ile hero koşulu (satır 31, 41).

Testler `replace` sözleşmesini mühürler:

- `tests/tezgah/surface.test.ts` ~489:  
  `expect(workbench).toContain('router.replace(tezgahDeskHref(id, deskTaskId) as Route, { scroll: false })');`

### 1.2 Neden geçmişte `/tezgah` kaydı kalmıyor / geri neden `/dashboard`?

**Kök neden:** `History.replace` mevcut geçmiş girdisini **üzerine yazar**; yeni girdi **eklemez**.

Tipik oturum yolu (kokpit kartı `/tezgah` açar — `lib/dashboard/command-center.ts` ~119):

| Adım | URL | History davranışı |
|---|---|---|
| A | `/dashboard` | push (normal Link / router) |
| B | `/tezgah` | push → yığın: `[…, /dashboard, /tezgah]` |
| C | araç seç → `router.replace('/tezgah?tool=proposal')` | **replace** → yığın: `[…, /dashboard, /tezgah?tool=proposal]` |

`/tezgah` (hub) girdisi silinmiştir. Bir adım geri = bir önceki kalıcı kayıt = `/dashboard`.

Aynı `replace` zinciri odak kromundaki «Diğer Araçlar» ve hub grup sekmeleri için de geçerlidir (`onSelectTool` / `selectTool` → yine `router.replace`). Araçlar arası geçiş de hub’ı geçmişe bırakmaz.

Ek: `selectTool` parametresiz `/tezgah` üretmez; `tezgahToolHref` her zaman `?tool=` basar. Hub’a dönüş için history-back dışında arayüz yolu da yok (bölüm 2.2).

---

## 2. Shell Üst Bar `<` Geri Butonu ve Breadcrumb

### 2.1 `<` oku: `router.back()` — sabit `/dashboard` href yok

`HeaderBar` geri okunu kendisi çizmez; `NavHistoryControls` yerleştirir:

```67:67:components/shell/header-bar.tsx
          {lessonKey ? <JuniorLessonHeaderNav lessonKey={lessonKey} /> : <NavHistoryControls />}
```

Geri tıklanınca:

```200:208:components/shell/nav-history-controls.tsx
      <HistoryButton
        label="Geri"
        disabled={!canGoBack}
        onClick={() => {
          if (!canGoBack) {
            return;
          }
          router.back();
        }}
      >
```

Sonuç: shell `<` ile tarayıcı Geri **aynı history yığınını** kullanır. `/dashboard` hedefi butona hard-code edilmemiştir; bölüm 1.2’deki `replace` yüzünden yığında bir önceki girdi dashboard’dır.

`canGoBack`, `lib/ui/nav-history.ts` imlecine (`index > 0`) dayanır; `pushState` / `replaceState` / `popstate` sarmalanarak güncellenir. `replace` length’i artırmaz → hub→tool adımı «geri gidebilir» bayrağını hub kaydı bırakmadan bırakır.

### 2.2 Breadcrumb: ebeveyn kök `/dashboard`

```23:30:lib/ui/breadcrumbs.ts
export const BREADCRUMB_HOME_HREF = "/dashboard" as Route;
/** Panel hiyerarşisinin kökü — kamu `/` "Anasayfa"sından ayrıdır (O2). */
export const BREADCRUMB_HOME_LABEL = ANASAYFA_NAV_LABEL;
// → "Çalışma Alanım"
```

`/tezgah` (ve query’li aynı pathname) için kırıntı: **Çalışma Alanım** (`/dashboard`) / **Tezgâh**.  
`HeaderBreadcrumb` ebeveyni `Link href={crumb.href}` ile basar (`header-breadcrumb.tsx` ~98–104). Bu, `<` history geri’sinden **ayrı** bir kokpit kaçışıdır; raporlanan «geri → dashboard» semptomunu history `replace` ile açıklar, breadcrumb hard-code’u ile değil.

Query (`?tool=`) breadcrumb path’ine girmez (`normalizeBreadcrumbPath` `?` / `#` kırpar — `breadcrumbs.ts` ~103); odak modunda da kırıntı hâlâ «Tezgâh», hub’a özel ara dilim yok.

### 2.3 Odak modunda «Tüm Araçlar / Tezgâh» hub dönüşü var mı?

**Hayır — parametresiz `/tezgah` hub’ına giden bağlantı yok.**

`TezgahFocusedChrome` (`components/tezgah/focused-chrome.tsx`):

| Öğе | Ne yapar | Hub (`/tezgah`) |
|---|---|---|
| Aktif araç etiketi | Salt okunur | — |
| «Diğer Araçlar» menüsü | `onSelectTool(id)` → yine `selectTool` → `replace(?tool=…)` | Hayır; başka araca geçer |
| «Yayındaki Sitelerim» | `href="/tezgah/sitelerim"` (oturumlu) | Hayır |

Dosya başlığı bunu bilinçli tasarım olarak not eder (satır 10–13): hub parametresiz kalır; odak şeridi yalnızca `?tool=` girişinde açılır. Hub’a dönüş UI’si tanımlanmamıştır.

`app/tezgah/page.tsx` odak girişinde PageHeader + Sitelerim satırını da gizler (satır 41–61); kullanıcıya «Tezgâh ana görünümü» sinyali zayıflar.

---

## 3. Ek Gözlem — `/dashboard` «Hoş Geldin, SUPER_ADMIN»

### 3.1 Başlık üretimi

```41:44:app/dashboard/page.tsx
  const title = copy.welcomeTitle({
    signedIn: true,
    displayName: board?.user?.displayName,
  });
```

```22:32:lib/copy/sen-voice/dashboard.ts
export function dashboardWelcomeTitle(input: {
  signedIn: boolean;
  displayName?: string | null;
}): string {
  if (!input.signedIn) {
    return OVERVIEW_TITLE;
  }
  const given = greetingGivenName(input.displayName);
  return given ? `${WELCOME_TITLE}, ${given}` : WELCOME_TITLE;
}
```

`greetingGivenName` (satır 10–19): trim → ilk boşluksuz token; e-posta (`@`) ise `null`. Rol / `SUPER_ADMIN` dalı **yok**.

`loadIdentityBoard` yalnız `User.displayName` okur (`lib/kernel/identity/load.ts` ~44, ~62); rol alanı seçilmez / başlığa basılmaz.

### 3.2 «Kullanıcı adı yoksa neden rol kodu?» — kodda böyle bir yol yok

| `displayName` | Başlık |
|---|---|
| `null` / `""` / yalnız boşluk | `Hoş Geldin` (rol eklenmez) |
| `"Ayşe Kaya"` | `Hoş Geldin, Ayşe` |
| `"vatandas@…"` (`@` içerir) | `Hoş Geldin` |
| `"SUPER_ADMIN"` (veya ilk token bu) | `Hoş Geldin, SUPER_ADMIN` |

Gözlenen `Hoş Geldin, SUPER_ADMIN` için en olası açıklama: profil `display_name` değerinin (veya ilk token’ının) literal `SUPER_ADMIN` olması — karşılama fonksiyonunun rol kodunu «isim yok» yedeklemesi **değil**. İsim yokken beklenen metin yalnız `Hoş Geldin`’dir (`tests/dashboard/citizen-surface.test.ts` ~108–114).

Platformda ayrı bir «rol» tablosu / enum’unun başlığa bağlandığı bir yol bu tarama kapsamında bulunmadı; `SUPER_ADMIN` çoğunlukla env kimliği / denetim aktörü bağlamında geçer (`SUPER_ADMIN_USER_ID`), dashboard karşılama SSOT’u değildir.

---

## 4. Kanıt özeti (dosya / satır)

| Bulgu | Dosya | Satır (yaklaşık) |
|---|---|---|
| Araç seçimi `router.replace` | `components/tezgah/workbench.tsx` | 1365–1376 |
| `?tool=` URL üretici | `lib/tezgah/catalog.ts` | 794–812 |
| Odak = `tool` sorgu varlığı | `components/tezgah/workbench.tsx` | 1032–1034, 2251–2260 |
| Sayfa hero gizleme; client URL yazmaz | `app/tezgah/page.tsx` | 25–31, 41–61 |
| Shell `<` → `router.back()` | `components/shell/nav-history-controls.tsx` | 200–208 |
| Header’a history kontrolleri | `components/shell/header-bar.tsx` | 67 |
| Breadcrumb kökü `/dashboard` | `lib/ui/breadcrumbs.ts` | 23–30, 118–140 |
| Odak: hub Link yok; «Diğer Araçlar» | `components/tezgah/focused-chrome.tsx` | 10–13, 65–134, 139–149 |
| Kokpit → `/tezgah` (push) | `lib/dashboard/command-center.ts` | 111–120 |
| Dashboard başlık = displayName | `app/dashboard/page.tsx` + `lib/copy/sen-voice/dashboard.ts` | 41–44 / 10–32 |
| `replace` test mührü | `tests/tezgah/surface.test.ts` | ~489 |

---

## 5. Tedavi yönü (yalnız tespit notu — bu aşamada uygulanmadı)

Olası düzeltme eksenleri (uygulama ayrı PR):

1. Hub → araç geçişinde `router.push` (veya yalnız ilk odakta push, araçlar arası replace).
2. Odak kromuna açık `Link href="/tezgah"` («Tüm araçlar» / «Tezgâh»).
3. Dashboard: rol benzeri `displayName` token’larını `greetingGivenName` içinde elemek veya profil seed’ini düzeltmek — navigasyon bug’ından bağımsız.

---

**Sonuç:** Raporlanan geri-navigasyon hatasının birincil kök nedeni Tezgâh araç seçiminde `router.replace` kullanılmasıdır; shell geri butonu history’yi doğru izler ve dashboard’a sabit bağlı değildir. Odak kromunda hub dönüş bağlantısı yoktur. «SUPER_ADMIN» karşılama metni rol yedeklemesinden değil, `displayName` içeriğinden üretilir.
`)