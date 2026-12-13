# 12. Panel Dikeyleri & Kurumsal İlan/Aday Eleme — Tespit Raporu

**Proje:** yetkin.ai  
**Aşama:** Tespit (kod değişikliği yok)  
**Tarih:** 2026-12-13  
**Rol:** Baş Mimarı + Ürün Yöneticisi + B2B SaaS  
**Kapsam:** Oturumlu operasyon merkezi — `app/(kernel)/panel/**`, `app/(kernel)/magazam/**`, `app/(kernel)/kurumsal/**`, `app/(public)/kurumsal/**`, `components/commerce/**`, `components/hibe/**`, `components/kurumsal/**`, `lib/commerce/**`, `lib/yetkinhibe/**`, `lib/sales/kurumsal*`, sol menü (`components/shell/sidebar-nav.tsx`), komuta merkezi (`app/dashboard/**`).  
**Önceki ilgili aşamalar:** `docs/08`–`09` (Tezgâh → e-ticaret/hibe köprüleri), `docs/10` (Kariyer/YetkinCV), `docs/11` (fiyat/PayTR). Bu rapor o belgeleri kopyalamaz; **oturumlu dikey odaları** yeniden okur.  
**Sınır:** Canlı env / prod DB okunmadı. Katalog tutarları uydurulmaz.

---

## 0. Yöntem ve yol düzeltmesi

- Bulgular yalnız kaynak koda dayanır; satır numaraları denetim anındaki dosya hâline göredir.
- “Kırık” = kullanıcıyı ortada bırakan, vaat ↔ kod sapması veya günlük iş akışının yarım kalması.
- “Soğuk” = teknik olarak çalışır ama KOBİ sadakatini düşüren sürtünme (çift yüzey, boş durum CTA’sız, lisans/kota duvarı).
- Düzeltme önerileri **tespit**tir; bu aşamada uygulanmamıştır.

### 0.1 Beklenen vs gerçek yol

| Beklenen (görev metni) | Gerçek (kod) |
|---|---|
| `app/(panel)/panel/**` | **Yok.** Panel sayfaları `app/(kernel)/panel/{e-ticaret,hibe}/` altındadır. |
| `lib/panel/**` | **Yok.** Panel mantığı `lib/commerce/**`, `lib/yetkinhibe/**`, `lib/sales/**`, `lib/dashboard/**`, `lib/kernel/modules.ts` üzerindedir. |
| `app/kurumsal/**` | Canlı işveren odası `app/(kernel)/kurumsal/ilanlar/`; kamu satış `app/(public)/kurumsal/`. Eski `app/kurumsal/**` **archived**’edir (`archived/app/kurumsal/**`). |

---

## 1. Panel dikeyleri envanteri ve bilgi mimarisi

### 1.1 Sol menü — oda sırası ve kaynaklar

SSOT oda defteri `lib/dronlar/kayit.ts` (`DRON_KAYIT`). Sol ray `components/shell/sidebar-nav.tsx` 104–110:

| Sıra | Kimlik | Yol | Menü etiketi | Kaynak |
|---|---|---|---|---|
| 1 | `dashboard` | `/dashboard` | Çalışma Alanım | `DRON_KAYIT` 38–46 |
| 1b | `magazam` (ek) | `/panel/e-ticaret` | E-Ticaret | `COMMERCE_NAV` — `lib/kernel/modules.ts` 28–33; sidebar 147–166 |
| 2 | `yetkinhibe` | `/panel/hibe` | YetkinHibe | `DRON_KAYIT` 137–145; rozet `badge` (sidebar 114) |
| 3 | `tezgah` | `/tezgah` | Tezgâh | `DRON_KAYIT` 88–96 |
| 4 | `career` | `/career` | Kariyer | `DRON_KAYIT` 67–75 |
| 4b | `kurumsal` (ek) | `/kurumsal/ilanlar` | Kurumsal | `KURUMSAL_NAV` — `modules.ts` 40–45; sidebar 168–185 |
| 5 | `junior` | `/junior` | Junior | Yalnız `showJunior` true iken (sidebar 99–101; `app-shell.tsx` → `canAccessJunior`) |

**Sol menüde yoktur (bilinçli):**

| Oda | Durum | Kanıt |
|---|---|---|
| Akademi `/academy` | `kapali: true` | `kayit.ts` 48–64 |
| Freelancer | `kapali: true` + env bayrağı | `kayit.ts` 77–86 |
| Young | `kapali: true` + env | `kayit.ts` 126–134 |
| Sosyal (`social`) | **Donmuş disk** (`FROZEN_DISK_ROOMS`) | `kayit.ts` 13–20, 193–195 |
| Cüzdan `/cuzdan` | Sol rayda değil; sağ üst hub chip | `KERNEL_SURFACES` `modules.ts` 15–20; `user-hub.tsx` 23 (cuzdan menüden süzülür, chip ayrı) |
| Profil / Pasaport | Hub menü | `KERNEL_SURFACES` |

`/magazam` liste yolu panel e-ticarete **yönlendirir** (`app/(kernel)/magazam/page.tsx` 4–6). Mağaza alt yolları (`/magazam/[storeId]/**`) CRUD yüzeyi olarak **kalır**.

### 1.2 Aktif panel odaları (oturumlu)

| Oda | Sayfa | Kokpit | Durum |
|---|---|---|---|
| E-Ticaret OS | `app/(kernel)/panel/e-ticaret/page.tsx` | `EcommerceOsCockpit` | **Canlı** — `requirePageSession` + `loadOsCockpit` |
| Hibe Masası | `app/(kernel)/panel/hibe/page.tsx` | `HibeOsCockpit` | **Canlı** — profil birleştirme + sekmeler |
| Kurumsal İK | `app/(kernel)/kurumsal/ilanlar/page.tsx` | `KurumsalOpsDeck` | **Canlı** — oturum zorunlu |
| Mağaza CRUD | `app/(kernel)/magazam/[storeId]/**` | form panelleri | **Canlı** — sahiplik `loadOwnerStore` → `notFound` |
| Çalışma Alanım | `app/dashboard/page.tsx` | `CommandCenter` | **Canlı** — beş komuta kartı |
| Junior | `/junior` | (ayrı kabuk) | **Kapılı canlı** — e-posta izin + oda env |
| Akademi / Sosyal / Freelancer / Young | — | — | **Kapalı / donmuş / iskelet** |

### 1.3 Navigasyon, empty state, onboarding

**Geçiş modeli:** Sol ray Link’leri + Dashboard komuta kartları (`lib/dashboard/command-center.ts` href’leri `/panel/e-ticaret`, `/panel/hibe`, `/kurumsal/ilanlar`). Sekme durumu query (`?sekme=`, `?magaza=`, `?mod=agency`).

**E-Ticaret onboarding:**

- MRP akış çubuğu 4 adım: Ürün → Kanal → Sipariş → Kâr (`os-cockpit.tsx` 199–251).
- Boş havuz kartı: “Ürün havuzu boş… Kartı yukarıda üretip havuza kaydet” (598–602).
- **Boşluk:** `view.stores.length === 0` iken mağaza seçici gizlenir (440–463); kargo “Önce bir mağaza seç” (`fulfillment-desk.tsx` 282–283); kâr “önce ürün ekle” (`profit-engines-panel.tsx` 499–504). **Açık “Mağaza aç → /magazam/yeni” CTA’sı kokpitte yoktur.** İlk ürün `action: "pool"` ile havuz mağazasını **sessizce** yaratır (`os-service.ts` `ensurePoolStore` 79–97). Dashboard sıfır mağazada bile CTA `/panel/e-ticaret`’e iner (`command-center.ts` 140–148), `/magazam/yeni` değil.

**Hibe onboarding:**

- Profil yokken “Üç adımda dosyana ulaş” (`os-cockpit.tsx` 179–202, `data-hibe-onboarding`).
- Analiz eksiklerinde “Şu alanları tamamla” gap kartı (404–413).
- Yönlendirici ve ikna edici; Tezgâh `proposal` köprüsü `hibeTezgahProposalHref` ile basılır (`os-cockpit.tsx` 158–169; `lib/tezgah/proposal/bridges.ts` 49–77).

**Kurumsal empty / kilit:**

- “Henüz ilan yok” (`screening-cockpit.tsx` ~670).
- Kota `missing` / `exhausted` / `unsold` → form kilit (`formLocked` 161–162, 441–455).
- Satın alma canlıysa fatura künyesi + rıza zorunlu (407–434); katalog kapalıysa “ön talep” (`unsold` → `#kurumsal-teklif`).

**Verdict (IA):** Sol menü B2B odalarını bulur; Hibe onboarding güçlüdür. E-Ticaret ilk gün “mağaza yok” hali **sessiz otomatik havuz** + sekmeli boş panellere yaslanır; KOBİ’ye “buradan başla” cümlesi zayıf. Kurumsal’da satış vitrini ile çalışma odası **çift yüzey**dir (aşağı §2.3).

---

## 2. B2B / KOBİ ana dikeylerin derin analizi

### 2.1 E-Ticaret OS (`/panel/e-ticaret`)

#### 2.1.1 Yüzey sözleşmesi

Sayfa başlığı: “Operasyon paneli — stok, kanal, sipariş ve kargo. Ürün CRUD mağazamda.” (`e-ticaret/page.tsx` 45–49). Kokpit bunu tekrarlar: “CRUD mağazam · operasyon bu panel” (`os-cockpit.tsx` 485–493).

Sekmeler (`OS_TABS` / `TABS`): `havuz` | `kanallar` | `siparis` | `kargo` | `buyume` (`os-rules.ts` 21; `os-cockpit.tsx` 32–38).

#### 2.1.2 Tezgâh → havuz aktarımı

| Kaynak | Mekanizma | Kanıt |
|---|---|---|
| Tezgâh `ecommerce` | `EcommerceDraftTransfer` → `POST /api/commerce/os` `action: "pool"` → `/panel/e-ticaret?sekme=havuz` | `ecommerce-draft-transfer.tsx` 14–15, 66–83 |
| Panel içi stüdyo | `ProductCardStudio` aynı `pool` aksiyonu | `product-card-studio.tsx` 127–137 |
| Tezgâh `pazaryeri` | `MasterSkuTransfer` → `POST /api/commerce/stores/{id}/imports/pazaryeri` | `master-sku-transfer.tsx` 135–149 |
| Havuz mağaza | Yoksa `POOL_STORE_NAME` ile `createCommerceStore` | `os-service.ts` 79–97 |

**Akış eksiksiz mi?** Ürün kartı üret → fiyat+stok → havuza yaz → panelde gör: **evet**. Pazaryeri CSV → mağaza seç/oluştur → import → havuz: **evet**.

#### 2.1.3 Sipariş / stok / radar / lisans

- Stok: taslak → onay (`stock-draft` / `stock-approve`); sahiplik `ownedProduct` (`store.ownerUserId`) — `os-service.ts` 112–116.
- Kanallar: Trendyol / HB / Amazon / N11 / Own Store; `comingSoon: false` (`os-rules.ts` 30–34). Lisanssız pazaryeri bağlama UI’da `lisans-kapisi` bloğu (`os-cockpit.tsx` 814–827).
- Sipariş/gelen kutu + kargo masası + büyüme (radar, kâr motorları, tedarikçi) bileşenleri **canlı**.
- Lisans bandı: deneme günü, kota, aktivasyon CTA (`LicenseStatusBand` 86–196).

#### 2.1.4 Kırık / yarım / soğuk noktalar

| Bulgu | Tür | Kanıt |
|---|---|---|
| Operasyon (panel) ↔ CRUD (`/magazam/[id]`) **çift yüzey** | Soğuk / sadakat | `e-ticaret/page.tsx` 49; `os-cockpit.tsx` 485–493; TY/HB eşlemesi mağazada, Amazon/N11 OS’ta (834–836) |
| Sıfır mağazada kargo/kâr “önce mağaza/ürün” der; **kurulum CTA yok** | Soğuk | `fulfillment-desk.tsx` 282–283; `profit-engines-panel.tsx` 499–504; kokpitte `/magazam/yeni` linki yok |
| Dashboard “mağaza aç” CTA yine panele iner | Soğuk | `command-center.ts` 140–148 |
| Deneme kotası bitince / lisans kapalıyken kanal bağlama duvarı | Beklenen kapı | `lisans-kapisi` + `license.gate` |
| Surface split bilinçli ama KOBİ günlük işinde “nerede ürün düzenlerim?” maliyeti yüksek | Mimari sürtünme | Link şeridi mağaza CRUD’a (488–493) |

**Verdict:** Havuz aktarımı ve OS çekirdeği **canlı ve tutarlı**. Kırık zincir yok; asıl risk **çift yüzey + boş mağaza onboarding’inin zayıf oluşu**.

---

### 2.2 Hibe & Teşvik (`/panel/hibe`)

#### 2.2.1 Sekme envanteri

| Sekme | İş | Bileşen |
|---|---|---|
| `analiz` | NACE/sektör + firma formu → uygunluk | Form GET `/panel/hibe` (`os-cockpit.tsx` 289–403) |
| `programlar` | Açık çağrı kataloğu | Liste + resmi ilan |
| `proje` | Ücretsiz taslak / tam dosya | `HibeProjectDesk` |
| `arsiv` | Kayıtlı dosyalar + export | `export?format=docx|pdf|md` |
| `basvuru` | Başvuru & evrak yaşam döngüsü | `HibeLifecycleDesk` |
| `ajans` | Ajans modu (`?mod=agency`) | `HibeAgencyDesk` |

#### 2.2.2 Ücretsiz ön tarama → ücretli Tam Proje Dosyası

1. **Ön uygunluk / analiz:** GET parametreleri birleşir (URL + mağaza seed + kayıtlı profil + köprü) — `hibe/page.tsx` 53–72; profil `saveHibeCompanyProfile`.
2. **Ücretsiz taslak:** `POST /api/tezgah/grant/generate` — `project-desk.tsx` 132–139; 429 → “Ücretsiz taslak hakkın doldu…” (23, 151–154).
3. **Tam dosya:** `POST /api/tezgah/grant/dossier` (wizard `details` ile); idempotency ödeme anahtarına bağlanabilir (`paymentCommandKey`, 59–62, 135–139).
4. **Doğrudan PayTR:** `HibeGrantDossierBuy` → `POST /api/tezgah/checkout` `kind: "grant-dossier"` (`grant-dossier-buy.tsx` 24–35).
5. **Fiyat bandı:** `hibe/dossier` (fallback eski tezgâh birimi) — `os-load.ts` 211–217; kokpitte “Tezgâh Pro aktif. Tam dosya yine liste tutarıyla tahsil edilir.” (`os-cockpit.tsx` 221).

#### 2.2.3 NACE / proje / Tezgâh proposal köprüsü

- NACE listesi `HIBE_FORM_LISTS.nace` — analiz formu (314–324).
- E-ticaret mağazasından prefill: `readStoreHibePrefill(session.id, storeId)` sahiplik filtreli (`store-prefill-live.ts` 9–16; `hibe/page.tsx` 43–45).
- Tezgâh `proposal` köprüsü: `hibeTezgahProposalHref` → `/tezgah?tool=proposal&kaynak=hibe&…` (`bridges.ts` 49–77).
- Ters yön: `proposalHibeAnalysisHref` → `/panel/hibe?sekme=analiz&fikir=` (`bridges.ts` 11–22).

#### 2.2.4 Eksik / soğuk

| Bulgu | Tür | Kanıt |
|---|---|---|
| İki tahsilat yüzeyi (PayTR butonu + cüzdan/dossier üretimi) | Soğuk (anlaşılır ama çift) | `HibeGrantDossierBuy` + `project-desk` 402/dossier |
| Ajans modu ayrı ürün; vitrin CTA `?mod=agency` | Canlı / niş | `hibe/page.tsx` 100–101 |
| Arşiv boş durumu düz metin | Hafif soğuk | `os-cockpit.tsx` 560–561 |
| Ön uyum “kurum kararı değildir” uyarısı dürüst | Güçlü | analiz satırları 444 |

**Verdict:** Ücretsiz → ücretli geçiş **eksiksiz mühürlü**. NACE analizi, proje üretimi ve proposal köprüsü **kapalı döngü**. Büyük kırık yok; çift ödeme anlatımı sadeleştirilebilir.

---

### 2.3 Kurumsal İlan & Aday Eleme (`/kurumsal`)

#### 2.3.1 İki yüzey

| Yüzey | Dosya | Rol |
|---|---|---|
| Kamu satış | `app/(public)/kurumsal/page.tsx` | Hero + paket kartları + **içinde OpsDeck** + ön talep formu |
| Oturumlu kokpit | `app/(kernel)/kurumsal/ilanlar/page.tsx` | Sol menü hedefi; yalnız ilan/kısa liste |
| API | `app/api/kurumsal/**` | `ilanlar`, `satin-al`, `davet`, `export`, `dogrulama` |

Sol menü **doğrudan** `/kurumsal/ilanlar` (`KURUMSAL_NAV`). Kamu sayfa “İlan & Eleme Kokpitini Aç” ile aynı odaya bağlar (`kurumsal/page.tsx` 125–127).

#### 2.3.2 Mutlu yol

1. Paket satın al: `POST /api/kurumsal/satin-al` — fatura künyesi zorunlu (tarihsel 422 ölü düğme yorumu satır 37–41); katalog `kurumsal/job-screening-pack`.
2. İlan aç: `POST /api/kurumsal/ilanlar` — entitlement kapısı (yorum: lisanssız 402).
3. Aday YetkinCV ile eşleşir / kısa liste; davet `…/davet`; CSV `…/export`; vergi doğrulama `…/dogrulama`.
4. Kota: paket başına ilan hakkı (`KURUMSAL_JOBS_PER_LICENSE`); kapalı ilan kotadan düşmez (UI 404–405).

#### 2.3.3 Kırık / soğuk adımlar

| Bulgu | Tür | Kanıt |
|---|---|---|
| Katalog pasifse self-servis satış yok → “ön talep” | Soğuk (dürüst) | `satin-al/route.ts` 98–105; UI `unsold` 444–453 |
| Fatura künyesi olmadan satın alma açılmaz | Beklenen kapı / sürtünme | `screening-cockpit.tsx` 419–422; route 81–83 |
| `formLocked` iken ilan formu gizlenir; satın alma üstte | Akış OK ama “önce öde” soğuk | 161–162, 441–455 |
| Ekip rozeti paketi yalnız teklif formu (self-servis kasa yok) | Bilinçli soğuk | `kurumsal/page.tsx` 170–191 + `#kurumsal-teklif` |
| Yol haritası kartları “Yakında” (ISO, Şirket Beyni) | Placeholder | `roadmap-cards.tsx` 29–51 |
| Kamu `/kurumsal` içinde tam OpsDeck + satış + talep = **bilişsel kalabalık** | Soğuk IA | `page.tsx` 129–206 |
| Tezgâh proposal → kurumsal prefill | Canlı köprü | `proposalKurumsalScreeningHref` + `ilanlar/page.tsx` 54–57 |

**Verdict:** Tahsilat hattı ve sahiplik mühürleri **onarıldı ve testli**. Kalan sorun ürün soğukluğu: kota/lisans duvarı, çift yüzey, “Yakında” yan ürünler, ekip paketinin teklife sıkışması.

---

### 2.4 Diğer panel odaları — canlı vs iskelet

| Oda | Durum | Not |
|---|---|---|
| Çalışma Alanım `/dashboard` | Canlı | 5 kart: Tezgâh, E-Ticaret, Hibe, Kariyer, Kurumsal |
| Tezgâh `/tezgah` | Canlı (üretim masası) | Panel dikeyi değil; sol menüde |
| Kariyer `/career` | Canlı | `docs/10` kapsamı |
| Junior `/junior` | Kapılı canlı | `showJunior` + `DRON_JUNIOR_ROOM_OPEN` |
| Cüzdan `/cuzdan` | Canlı (hub) | Panel dikeyi değil; dönüş köprüleri e-ticaret/hibe |
| Akademi `/academy` | **Kapalı** (`kapali: true`) | Sol menüde yok; nabız boş |
| Sosyal | **Donmuş** | `FROZEN_DISK_ROOMS` |
| Freelancer / Young | Kapalı | Env ile açılabilir |
| Kurumsal “ISO / Şirket Beyni” | Placeholder kart | `roadmap-cards.tsx` |

---

## 3. Güvenlik, yetkilendirme ve veri izolasyonu

### 3.1 Ortak desen

Oturum: sayfalar `requirePageSession`; API’ler `auth: "session"` + `requireSession`. Kaynak kimliği URL’den alınır; **sorgu her zaman `ownerUserId` / `userId` ile kısıtlanır**; yoksa 404 (`MISSING` / “Dosya bulunamadı” / `notFound()`).

### 3.2 E-Ticaret

| Katman | Kontrol | Kanıt |
|---|---|---|
| OS yükleme | `commerceStore.findMany({ where: { ownerUserId: userId } })` | `os-load.ts` 97–99 |
| OS mutasyon | `ownedProduct` / `findStoreForOwner` | `os-service.ts` 112–116, 524–526 |
| CRUD servis | `requireStore` → `findStoreForOwner` → 404 | `service.ts` 139–144 |
| Mağaza sayfası | `loadOwnerStore` → `notFound` | `magazam/[storeId]/page.tsx` 23–26 |
| Hibe mağaza seed | `ownerUserId: userId` | `store-prefill-live.ts` 16 |

### 3.3 Hibe

| Uç | Kontrol | Kanıt |
|---|---|---|
| Dossier export | `hibeDossier.findFirst({ where: { id, userId: user.id } })` | `dossier/[id]/export/route.ts` 64–68 |
| Başvuru / belge / müşteri | `ownedApplication` / `userId` filtreleri | `application-service.ts` 238–244, 302–305 |

### 3.4 Kurumsal

| Uç | Kontrol | Kanıt |
|---|---|---|
| PATCH ilan | `ownerUserId: user.id` | `ilanlar/[id]/route.ts` 15, 42–45 |
| Export / davet / doğrulama | aynı sahip filtresi | ilgili route’lar; load `ownerUserId` |
| Kota kilidi | `pg_advisory_xact_lock` + `ownerUserId` | `kurumsal-screening-load.ts` 153–165 |
| Test mühürü | `tests/sales/kurumsal-idor.test.ts`, `kurumsal-denetim-r2.test.ts` | çapraz işveren 404 |

### 3.5 Boşluklar / dikkat

| Bulgu | Risk | Not |
|---|---|---|
| `verify:idor-seals` script’i freelancer/kariyer/authorize ağırlıklı; commerce/kurumsal ayrı test dosyalarında | Düşük | Kurumsal IDOR testleri güçlü; commerce sahiplik servis katmanında yaygın |
| Webhook’lar mağaza kimliğiyle eşleşir (`ownerUserId` store’dan) | Beklenen | Mağaza kimlik bilgisi sızarsa kanal riski — oturum IDOR’dan ayrı tehdit modeli |
| Çapraz tenant “storeId tahmin” | Kapalı | `findStoreForOwner` / `store: { ownerUserId }` |

**Verdict:** Panel ve kurumsal API’lerde **sahiplik kontrolleri eksiksiz görünüyor**; bilinen tarihsel kurumsal “satın alma yok / 422 fatura” sorunları kod yorumlarıyla kapatılmış. Yeni IDOR bulgusu yok; regression testleri korunmalı.

---

## 4. Önceliklendirilmiş iyileştirme matrisi

### P0 — Sadakat / günlük iş (hemen)

1. **E-Ticaret sıfır-mağaza onboarding:** Kokpitte `stores.length === 0` iken tek kart: “Mağaza aç” → `/magazam/yeni` + “İlk ürünü havuza yaz” (stüdyo). Dashboard `commerceOpenCta` href’ini `/magazam/yeni` veya aynı onboarding anchor’ına çek (`command-center.ts` 140–148).
2. **Operasyon ↔ CRUD birleşik anlatım:** Panel üstünde “Bugün ne yapacağım?” mini haritası: Havuz (ürün) · Kanallar · Sipariş · Kargo; CRUD linklerini sekmeye gömülü CTA yap. Çift yüzey bilinçli kalabilir ama **tek iş günü dili** şart.
3. **Kurumsal ilk işveren hunisi:** `/kurumsal/ilanlar` açılışında kota `missing` ise tek kolonlu “1) Fatura 2) Satın al 3) İlan aç” stepper; kamu `/kurumsal` içindeki çift OpsDeck+satış kalabalığını sadeleştir (satış vitrin / kokpit ayrımı net).

### P1 — Dönüşüm ve akış cilası

4. **Hibe ödeme anlatımı tek cümle:** PayTR butonu vs cüzdan/dossier üretimini “Tam dosya = tek tutar; ödeme buradan veya üretim anında” diye birleştir.
5. **Lisans/deneme bitiş → net next step:** Kanal `lisans-kapisi` ve deneme kota bitişinde paket seçiciye (`?plan=`) derin link.
6. **Pazaryeri → panel geri bildirimi:** `MasterSkuTransfer` sonrası “Havuzu aç” linki zaten var; panoda “N kart taslak” toast + kritik stok uyarısı bağla.
7. **Kurumsal katalog honesty:** Paket `unsold` iken sol menü/kokpitte “Satışa kapalı — ön talep” rozeti; boş form kilidini yumuşatmadan dürüst etiket.

### P2 — Genişleme / iskelet

8. Akademi oda açılışı ürün kararı (şu an `kapali: true`).
9. Kurumsal yol haritası “Yakında” kartlarını ya kaldır ya waitlist ölçümle (`roadmap-cards.tsx`).
10. Ajans modu KPI + müşteri boş durumu (`agency-desk.tsx` “portföyün boş”) için örnek veri / demo tur.
11. Sosyal / Freelancer donmuş odaları menü vaadine hiç bağlama (zaten yok — koru).

---

## 5. Tespit özeti (tek bakış)

| Dikey | Canlılık | En kritik sürtünme |
|---|---|---|
| E-Ticaret OS | Yüksek | Çift yüzey (panel/magazam) + boş mağaza CTA’sız |
| Hibe | Yüksek | Ödeme yüzeyi çift; onboarding iyi |
| Kurumsal | Yüksek (kota/katalog bağlı) | Satış↔kokpit kalabalığı; lisans-önce form; “Yakında” yan ürünler |
| Akademi / Sosyal | Kapalı / donmuş | Panel vaadi yok (doğru) |
| Güvenlik | Güçlü | Sahiplik filtreleri + kurumsal IDOR testleri |

**Genel verdict:** Oturumlu B2B operasyon merkezi **iki gerçek dikey (E-Ticaret + Hibe) + bir İK odası (Kurumsal)** üzerine kuruludur; `lib/panel` diye ayrı bir katman yoktur. Tezgâh köprüleri (ecommerce / pazaryeri / proposal) panellere **bağlıdır**. Kırık tahsilat/IDOR zinciri tespit edilmedi. KOBİ sadakatini yükseltmek için asıl iş: **ilk gün onboarding**, **tek yüzey dili** ve **Kurumsal hunisinin sadeleştirilmesi** (P0).
