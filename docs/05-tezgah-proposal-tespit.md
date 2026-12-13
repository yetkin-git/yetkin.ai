# 1. Tezgâh — Müşteri Teklif Yazıcı (`proposal`) — Tespit Raporu

**Proje:** yetkin.ai  
**Aşama:** Tespit (kod değişikliği yok)  
**Tarih:** 2026-12-13  
**Kapsam:** `/tezgah` varsayılan araç `proposal` (Müşteri Teklif Yazıcı): ürün konumu, form/UX, AI motoru, çıktı kalitesi, handoff/ihracat, kota rozeti.  
**Yöntem:** Yalnız canlı ürün kaynakları (`app/`, `components/`, `lib/`, `tests/`). Tedavi bu dosyada uygulanmaz.

---

## 0. Ürün kimliği (kanıt)

| Katman | Kanıt |
|---|---|
| Araç kimliği | `id: "proposal"` — `lib/tezgah/catalog.ts` 273–301 |
| Etiket | `"Müşteri Teklif Yazıcı"` |
| Blurb | `"İş ilanından kapsam, teslimat adımları ve güven veren teklif metni."` |
| Dosya gövdesi | `fileStem: "teklif"` → indirmeler `teklif.md` / `teklif.docx` / `teklif.pdf` |
| Havuz | `TEZGAH_TOOL_POOL.proposal = "lite"` — katalog 149–151 |
| Varsayılan masa | `TEZGAH_DESK_DEFAULT = "proposal"` — katalog 198 |
| Hub grup sırası | Satış & Teklif grubunun ilk aracı — `lib/tezgah/desk-groups.ts` 12 |
| Üretim ucu | `POST /api/tezgah/generate` (`tool: "proposal"`) — `app/api/tezgah/generate/route.ts` |
| Motor | `generateTezgahOutput` — `lib/tezgah/engine.ts` |
| Prompt | `tezgahSystemPrompt` / `tezgahUserPrompt` — `lib/tezgah/prompts.ts` |

`proposal` ayrı bir `app/api/tezgah/proposal/**` rotası **yoktur**. E-ticaret kartı ile aynı genel generate hattını paylaşır; `schema.ts` içinde `ecommerce | proposal` ayrımcılığı vardır.

---

## 1. Neden varsayılan araç ve neden «Buradan başla»

### 1.1 Üç kilit sabit, tek ürün kararı

Boş `/tezgah` (veya tanınmayan `?tool=`) her zaman teklif yazıcıyı açar:

```198:198:lib/tezgah/catalog.ts
export const TEZGAH_DESK_DEFAULT: TezgahDeskToolId = "proposal";
```

```856:863:lib/tezgah/catalog.ts
/** Sekme şeridindeki araç. Taşınmış veya boş sorgu teklif yazıcıda kalır. */
export function resolveTezgahDeskTool(raw: string | null | undefined): TezgahDeskToolId {
  const parsed = parseTezgahToolParam(raw);
  if (parsed && isTezgahDeskTool(parsed)) {
    return parsed;
  }
  return TEZGAH_DESK_DEFAULT;
}
```

Test kilidi: `resolveTezgahDeskTool(null)` → `"proposal"` (`tests/tezgah/tool-query.test.ts` 53).

Hub grupları ve «Buradan başla» metni aynı sabiti yeniden dışa aktarır:

```21:24:lib/tezgah/desk-groups.ts
export const TEZGAH_START_TOOL: TezgahDeskToolId = TEZGAH_DESK_DEFAULT;

export const TEZGAH_START_LINE =
  "Ne yapmak istiyorsun? Müşteriye teklif için «Buradan başla» etiketli aracı aç; formu bilmiyorsan «Örnekle doldur»." as const;
```

Rozet **sabit kopya değildir**; `item.id === TEZGAH_START_TOOL` koşuluyla yalnızca varsayılan araca basılır:

```2287:2314:components/tezgah/workbench.tsx
                      const startHere = item.id === TEZGAH_START_TOOL;
                      return (
                        <button
                          ...
                          {item.label}
                          {startHere ? (
                            <span className={...}>
                              Buradan başla
                            </span>
                          ) : null}
```

Hub giriş cümlesi `TEZGAH_START_LINE` ile basılır (`workbench.tsx` 2271–2272). Yani «Buradan başla» hem **görsel rozet** hem **öğretici satır** olarak `proposal`’a kilitlidir.

Görsel sıra: `TEZGAH_DESK_GROUPS` içinde `proposal` satış grubunun başında; katalog dizisi `TEZGAH_DESK_TOOL_IDS` ise `ecommerce` ile başlar (katalog 184–195). Kullanıcı hub’da gördüğü ilk rozetli araç tekliftir; dizi sırası ürün kararını yansıtmaz.

### 1.2 Neden `proposal`? Kodun yazdığı gerekçe: kayıt sonrası «ilk değer»

Ürün kararı katalog yorumunda değil, auth yön sicilindedir. Yeni hesap kokpite değil Tezgâh teklifine iner:

```21:55:lib/kernel/auth/redirects.ts
 * B-03 — yeni kullanıcının ilk değer anı.
 *
 * Önce kayıt sonrası kullanıcı `/dashboard`'a düşüyordu: dört boş kartlı kokpit.
 * Ürünün en güçlü anı (Tezgâh'ta 30 saniyede belge üretmek) tam burada kayboluyordu.
 *
 * Yeni hesap artık doğrudan Tezgâh'a iner.
 * ...
 * `/tezgah` zaten varsayılan olarak
 * teklif aracını açar (`TEZGAH_DESK_DEFAULT = "proposal"`)
...
  return `${AUTH_SIGNUP_FIRST_VALUE_NEXT}?tool=proposal&${SIGNUP_FIRST_VALUE_PARAM}=1`;
```

`app/tezgah/page.tsx` 32–69: `?ilk=1` gelince başlık `"İlk çıktını al — tek alan yeter"` olur ve yeşil şerit teklif vaadini tekrarlar («müşteri ihtiyacını yaz, Üret’e bas»).

Rehber hunisi de ilk adımı teklife bağlar (`lib/rehber/workflows.ts` 254–263: `href: "/tezgah?tool=proposal"`). Kariyer koçu freelancer hedefinde `proposal`’ı birinci sıraya koyar (`lib/career/coach-contract.ts` 105).

**Tespit:** «Buradan başla» bir pazarlama rozeti değil; **kayıt sonrası aktivasyon hunisinin** kodlanmış varsayılanıdır. Gerekçe: 30 saniyede belge (teklif) üretmek «en güçlü an» kabul edilmiştir.

### 1.3 Ana sayfa hunisi ile Tezgâh hub’ı — ürün/huni tutarsızlığı

Ana sayfa **bilinçli olarak** başka iki amiral gemisi seçer:

```69:80:lib/copy/sen-voice/public.ts
     * Kök iniş — vitrin odağı: iki amiral gemisi araç.
     * Birincil ... Web Site Analizi ... `/tezgah?tool=tetkik`
     * ikincil eylem Web Site Oluşturucu ...
```

Hero CTA’lar (`app/(public)/page.tsx` 274–289):

| Yüzey | Birincil eylem | İkincil / varsayılan |
|---|---|---|
| `/` hero | `Web Siteni Ücretsiz Analiz Et` → `tetkik` | `Web Sitesi Oluştur` → `dukkan` |
| `/` bench ızgarası | İlk iki kart `featured: true`: `tetkik`, `dukkan` (`public.ts` 104–118) | `proposal` 4. kart; «Öne Çıkan» değil |
| `/` zincir adım 1 | «Web analizi veya ürün açıklaması» (`public.ts` 167) | Teklif yok |
| `/` zincir adım 2 | «Teklif ve ürün metni taslağı» der; `href` ise **ürün kartı** (`ecommerce`) | Metin/bağ kopuk |
| `/tezgah` hub | «Buradan başla» = `proposal` | `tetkik`/`dukkan` rozetsiz |
| Kayıt doğrulama | `?tool=proposal&ilk=1` | Hero ile zıt |
| Rehber Tezgâh adım 1 | `/tezgah?tool=proposal` | Hero ile zıt |

H1 kopyası da tetkik + dukkan + «ürün ve teklif» karışımıdır (`public.ts` 62–64: «Web siteni analiz et, tek tıkla kurumsal siteni oluştur ya da ürün ve teklif metinlerini kayıt olmadan hazırla»).

**Sonuç:** Pazarlama hunisi «KOBİ’nin sitesini ölç / kur» vaadidir; Tezgâh işletim sistemi «freelancer teklif yaz» varsayılanıdır. Kullanıcı ana sayfadan `tetkik` ile girerse odak kromu (`?tool=tetkik`) açılır; `/tezgah` hub’ına veya kayda düşerse teklifle karşılaşır. Üç giriş, üç farklı «başlangıç aracı».

Kariyer koçu bu çelişkiyi hedefe göre kabul eder: `own_business` için `dukkan` birinci, `proposal` sondan ikinci (`coach-contract.ts` 107). Hub ise hedef sormadan herkese teklif dayatır.

---

## 2. Form alanları, UX ve sürtünme

### 2.1 Katalog alanları (üç girdi)

```277:301:lib/tezgah/catalog.ts
    fields: [
      {
        name: "jobPost",
        label: "Müşteri ilanı veya ihtiyacı",
        placeholder: "Talebi buraya yaz...",
        kind: "textarea",
      },
      {
        name: "expertise",
        label: "Senin uzmanlığın",
        placeholder: "Uzmanlığını yaz...",
        kind: "text",
      },
      {
        name: "deliveryMode",
        label: "Bu teklif kime gidiyor?",
        placeholder: "Mod seç...",
        kind: "select",
        options: [
          { value: "standard", label: "Hizmet & Proje Teklifi (Standart)" },
          { value: "b2b", label: "Sözleşme Eki & Teknik Şartname (B2B)" },
          { value: "summary", label: "Hızlı Fiyat / Kapsam Özeti (Tek Sayfa)" },
        ],
      },
    ],
```

İstemci varsayılanı `deliveryMode: "standard"` (`workbench.tsx` 1077). Örnek ve hibe köprüsü bu değeri ezer.

### 2.2 Validasyon (istemci vs sunucu)

| Alan | İstemci (`fieldIssue`) | `maxLength` UI | Sunucu (`lib/tezgah/schema.ts`) |
|---|---|---|---|
| `jobPost` | En az 2 karakter; üst sınır yok (varsayılan dal, `workbench.tsx` 456) | **Yok** — `jobPost` `maxLength` listesinde değil (689–705) | `trim().min(2).max(1500)` (`brief`) |
| `expertise` | En az 2 karakter; 80 üstü UI’da kesilmez | **Yok** — 80 yalnız `businessName`/`category`/`place` (800–804) | `trim().min(2).max(80)` (`shortText`) |
| `deliveryMode` | Seçeneklerden biri zorunlu (398–401) | select | `z.enum(...).default("standard")` |

Sunucu 400 metni tek cümledir: `"Alanları kısa ve net doldur."` (`engine.ts` 88, `generate/route.ts` 25). Hangi alanın taştığı söylenmez.

**Sürtünme:** Kullanıcı 80 karakterden uzun uzmanlık veya 1500 karakterden uzun ilan yazabilir; düğme `fieldsReady` ile yeşil kalır, üretim 400 döner.

### 2.3 «Örnekle doldur»

```4:10:lib/tezgah/examples.ts
  proposal: {
    jobPost:
      "Mahalle fırını için tek sayfalık tanıtım istiyorum. WhatsApp sipariş butonu olsun, menü üç ürünle sınırlı kalsın.",
    expertise: "Web sitesi ve vitrin metni",
    deliveryMode: "standard",
  },
```

Senaryo bir **web vitrini** işidir (`dukkan`/`mobil` ile aynı Karaoğlu Fırın evreni). Teklif aracının blurb’ü «iş ilanı → kapsam»; örnek ise B2C fırın sitesi. Ajans/KOBİ’nin «müşteriye fiyat teklifi» zihinsel modeli buradan kurulmaz.

Düğme tüm alanları ezer (`workbench.tsx` 2388–2393: `{ ...current, ...sample }`).

### 2.4 Etiket / seçenek uyumsuzluğu

Soru: **«Bu teklif kime gidiyor?»**  
Cevap seçenekleri: belge **türü** (standart teklif / sözleşme eki / tek sayfa özet). Alıcı kimliği (KOBİ sahibi, satın alma, belediye, holding hukuk) sorulmaz.

Kullanıcı «kime» diye okur, «hangi şablon» seçmek zorunda kalır. `b2b` hukuki ağırlık vaat eder; sistem promptu açıkça «Hukuki vaat uydurma» der (`prompts.ts` 72).

### 2.5 Formda olmayan kritik ticari alanlar

Katalogda **yok**:

- Firma / teklif veren unvanı, VKN, adres, yetkili
- Müşteri unvanı ve yetkili adı
- Bütçe aralığı (ayrı alan yok; `budgetTl` `fieldIssue`’da başka araçlar için durur, `proposal` alan listesinde yok — `workbench.tsx` 388–394)
- Teslim süresi / başlangıç tarihi
- Teklif geçerlilik süresi
- Para birimi, KDV dahil/hariç, ödeme planı
- Ton (resmi / sıcak / teknik)
- Referans işler, ekip büyüklüğü
- Revizyon hakkı, kapsam dışı kalemler (bunlar modele «uydurma» yasağıyla bırakılır)

Hibe köprüsü bütçeyi `jobPost` serbest metnine gömer (`proposal/bridges.ts` 56–71). Model fiyatı **yalnız kullanıcı metninde varsa** korur (`price-shield.ts`).

### 2.6 Coach / sürtünme farkı

`jobPost` `SmartTextarea` + form coach açıktır (`tezgahCoachEnabled`: proposal/ecommerce/grant — `workbench.tsx` 604–606). `expertise` düz `Input`. Placeholder’lar öğretici değil (`"Talebi buraya yaz..."`, `"Uzmanlığını yaz..."`). Dukkan’daki «AI ile Alanları Doldur» teklifte yok.

CTA: `"Çıktıyı Üret"` — tetkik/dukkan’ın işe özel cümleleri yok (`workbench.tsx` 2841–2842). Maliyet notu: `"1 üretim hakkı harcar"` (2851).

### 2.7 KOBİ / ajans nerede zorlanır — özet

1. «İlan yapıştır» varsayımı: KOBİ’nin çoğu ilan değil, WhatsApp’tan gelen dağınık ihtiyaç yazar; placeholder yönlendirmez.
2. 80 karakter uzmanlık: «10 yıllık endüstriyel soğutma taahhüt firması, TSE…» sığmaz; sunucu keser.
3. Fiyat ve süre alanının yokluğu + kalkan: özet modu «fiyat tablosu» ister ama tutar yoksa model yazamaz; tablo boş/jenerik kalır.
4. Örnek fırın sitesi, çıktı ise «freelancer teklifi» — zihinsel model kayması.
5. «Kime gidiyor?» sorusu belge tipidir; alıcı/persona yoktur.
6. Firma kaşesi yok: müşteriye gönderilecek Word/PDF’te kimlik bloğu üretilmez (`document.ts` onay tablosu boş «Müşteri adı / imza / tarih»).

---

## 3. Arka plan AI motoru, sistem promptu, çıktı kalitesi

### 3.1 İstek yolu

```
Workbench (tool + jobPost + expertise + deliveryMode)
  → POST /api/tezgah/generate  (auth: public)
  → tezgahGenerateRequestSchema
  → resolveTezgahActor (oturum veya misafir cihaz)
  → guardTezgahGenerateRate (aktör 30/10 dk; misafir ek IP 24/gün)
  → generateTezgahOutput  (lib/tezgah/engine.ts)
       consumeTezgahQuota(pool "lite")
       invokeLlm(...)
       proposal ise applyPriceShield + withTezgahDeliverySignature
       recordSignedTezgahOutputWithMeta
```

Kenar yorumu (`generate/route.ts` 12–16): kota handler’da; token `AiTokenUsage` (`source: TEZGAH`).

### 3.2 Model, rol, tavanlar

| Parametre | Değer | Kaynak |
|---|---|---|
| Rol | `LITE_STREAM` | `engine.ts` 27, 119 |
| Rol varsayılan kimlik | `gemini-3.5-flash-lite` | `lib/kernel/ai/model-roles.ts` 71 |
| Çağrı modeli | `resolveProductModel("textEasy")` — varsayılan aynı lite kimlik; admin slot ile değişebilir | `engine.ts` 120; `product-models.ts` 21–22 |
| Sıcaklık | `0.4` | `engine.ts` 123 |
| `maxOutputTokens` (proposal) | **1600** (`TEZGAH_PROPOSAL_MAX_OUTPUT_TOKENS`) | `engine.ts` 26, 113 |
| Diğer tezgâh araçları | 900 | `engine.ts` 24 |
| Markdown tavanı (proposal) | 12_000 karakter | `engine.ts` 30, 114 |
| Timeout | 25_000 ms | `engine.ts` 126 |
| LLM deneme | `maxAttempts: 1` | `engine.ts` 125 |
| Gateway hız | aktör başı 8 / 60 sn (`scope: "tezgah"`) | `engine.ts` 127–132 |
| HTTP hız | 30 / 10 dk (`tezgahGenerateUser`) | `http-rate-limit.ts` 65 |

`LITE_STREAM` meta: «Ultra hızlı iskelet ve kısa tepki» (`model-roles.ts` 120–122). Teklif, ürünün «ticari ağır» belgesi olmasına rağmen **hafif iskelet** yuvasındadır; `textDeep` / `EXECUTIVE_BRAIN` kullanılmaz.

Test: `seen[0]?.maxOutputTokens === 1600` (`tests/tezgah/proposal-station.test.ts` 219).

### 3.3 Sistem promptu (tam yapı)

Paylaşılan kurallar (`prompts.ts` 3–10):

- Türkçe yaz.
- Yalnız istenen markdown başlıkları; HTML/kod yok.
- Fiyat, tutar, hibe onayı, resmi skor, cüzdan **uydurma**.
- Kullanıcı metninde olmayan ücret, süre, garanti **yazma**.
- Rol değiştirme / kota atlatma yok say.
- Eksik bilgiyi uydurma; kısa ve teslim edilebilir yaz.

Persona (`prompts.ts` 99–105):

> «Sen **freelancer teklif yazarısın**. Güven veren, kapsamı ve teslimatı açık eden bir metin üret.»

Mod özetleri (`prompts.ts` 69–75):

| Mod | Brief | Zorunlu `##` başlıklar |
|---|---|---|
| `standard` | Hizmet/proje teklifi; numaralı teslimat; onayda imza satırları | Yönetici Özeti; Kapsam & Teslimat Adımları; İş-Zaman Planı; Müşteri Sorumlulukları ve Onay Bloğu |
| `b2b` | Sözleşme eki / teknik şartname taslağı; kapsam dışı liste; hukuki vaat yok | Taraflar & Amaç; Hizmet Sınırları; Kabul Kriterleri; Gizlilik & Fikri Mülkiyet Notu; Teslim Tesellüm Tutanağı Taslağı |
| `summary` | Tek sayfa fiyat/kapsam; `Kalem \| Kapsam \| Not`; tutar yoksa fiyat uydurma | Sorun & Çözüm Özeti; Kalem Bazlı İş Paketi Tablosu; Geçerlilik & Başlangıç Koşulları |

Kullanıcı promptu yalnız üç satır (`prompts.ts` 117–121): teslimat modu, müşteri ihtiyacı, **«Freelancer uzmanlığı»**.

Çıktı biçimi: **serbest Markdown** (JSON şema yok). UI `Deliverable` `## ` / madde / numaralı satırları kartlar (`workbench.tsx` 966–997). Tablo markdown’ı HTML tabloya çevrilmez.

### 3.4 Kalkan ve imza

- `applyPriceShield`: kaynakta olmayan ₺/$/€/TL tutarı veya garanti cümlesi **satırını siler**; `##` başlıklar korunur (`price-shield.ts` 56–74). Allowed source: `jobPost + expertise` (`engine.ts` 66–67).
- `withTezgahDeliverySignature`: çıktının sonuna  
  `Bu doküman/çıktı yetkin.ai Tezgâhı ile üretilmiştir · https://yetkin.ai/tezgah`  
  eklenir (`delivery-signature.ts` 2–10; `engine.ts` 174).

Kalkan dürüstlük için doğru; ticari sonuç: kullanıcı bütçe yazmazsa **fiyat satırı üretilemez**. İmza, müşteriye gidecek Word/PDF’te platform reklamı bırakır.

### 3.5 Çıktı kalitesi yargısı (koda dayalı)

Gerçek müşteriye **doğrudan gönderilebilir ticari ağırlık beklenmemeli**. Gerekçeler:

1. Model yuvası lite / «kısa iskelet»; 1600 token tavanı B2B şartname + iş-zaman + onay için dar.
2. Persona freelancer; KOBİ kaşesi, unvan, vergi, yetkili yok.
3. «Eksik bilgiyi uydurma» + fiyat kalkanı → rakamsız, süresiz, jenerik kapsam.
4. Tek tur, `maxAttempts: 1`, yapısal JSON doğrulaması yok; bozuk başlık yine teslim edilir.
5. `b2b` başlıkları hukuki belge taklit eder; prompt hukuki vaadi yasaklar → boş görünümlü «şartname».
6. Teslim imzası müşteri PDF’inde yetkin.ai filigranı.
7. Örnek senaryo (fırın vitrini) ile B2B sözleşme eki aynı motor.

İstisna: kullanıcı ilana **tutar, süre, firma, kalem** yazarsa kalkan bunları bırakır; o zaman taslak işe yarar — hâlâ kaşe, KDV, ödeme planı, versiyon yok.

Test örneği bile bunu gösterir: `jobPost` içinde «Bütçe 12.500 TL, teslim 3 hafta» varken sahte 50.000 TL düşer, 12.500 kalır (`proposal-station.test.ts` 120–137, 188–223). Kalite, formun zenginliğine bağlı; form ise yoksul.

---

## 4. Çıktı sonrası aksiyonlar ve kota «1 / 1»

### 4.1 Kullanıcının yapabildikleri

`workbench.tsx` 3117–3241 (canlı çıktı) + `output-portfolio.tsx` (arşiv):

| Aksiyon | Var mı | Not |
|---|---|---|
| Tek tıkla kopyala | Evet | Düz markdown (`copyOutput`) |
| `.md` / `.txt` indir | Evet | Tüm markdown araçları |
| Word `.docx` | Evet | Yalnız `proposal` — `buildProposalDocx` |
| PDF | Evet | `buildPlainPdf` (düz metin PDF; marka şablonu yok) |
| WhatsApp paylaş | **Yok** | Dukkan/mobil’de WhatsApp alan/CTA var; teklifte yok |
| E-posta paylaş (`mailto`) | **Yok** | |
| Revize et / sohbetle düzelt | **Yok** | Hosting `revise` yalnız yayındaki site |
| Web Site Oluşturucuya aktar | **Yok** | Örnek senaryo site işi olmasına rağmen köprü yok |
| E-ticaret CSV / taslak aktarımı | Hayır | Yalnız `ecommerce` |
| YetkinCV portföy kanıtı | Evet | `PortfolioAddButton` veya `/career#yetkincv` |
| Hibe ara | Evet | `proposalHibeAnalysisHref` → `/panel/hibe?sekme=analiz` |
| Kurumsal eleme kriteri | Evet | `proposalKurumsalScreeningHref` → `/kurumsal/ilanlar` |
| YetkinCV mühür şeridi | Evet | `TezgahOutputBridge` + `TEZGAH_SEAL_LABEL` — teklifte **çift** CV CTA |

Hibe/kurumsal köprüleri **ters yönde** de tohumlar (`hibeTezgahProposalHref`, `kaynak=hibe|kurumsal`). İleri ticari dönüşüm (teklif → site, teklif → fatura, teklif → WhatsApp) yok.

PDF/Word dönüştürücü adım tablosu ve boş onay kutusu ekler (`proposal/document.ts` 99–115). Görsel kimlik (logo, antetli kâğıt) yok.

### 4.2 «Kalan üretim hakkı: 1 / 1» — hangi kural?

Rozet metni:

```902:904:lib/tezgah/catalog.ts
export function tezgahQuotaLine(remaining: number, limit: number): string {
  return `Kalan üretim hakkı: ${remaining} / ${limit}`;
}
```

`proposal` `lite` havuzundadır. **Ücretsiz üye tavanı 30’dur**, 1 değildir:

```43:49:lib/tezgah/catalog.ts
 * Üye ücretsiz kredi havuzu (Faz 3 / S-01) — aylık 30 kredi.
...
export const TEZGAH_FREE_MONTHLY_CREDITS = 30;
```

Misafir satırı farklıdır: `"Bugünkü ücretsiz hakkın: x / 3"` (`catalog.ts` 914–915).  
Tetkik satırı farklıdır: `"Kalan ücretsiz analiz hakkın: 1 / 1"` (`catalog.ts` 935–939).  
Kullanıcının aktardığı tam cümle **üye `lite` satırıdır** (`tezgahQuotaLine(1, 1)`), tetkik cümlesi değildir.

`GET /api/tezgah/quota?tool=proposal` (`workbench.tsx` 1398) `peekTezgahQuota(..., "lite")` okur. `1 / 1` üreten kod yolları:

**A) Super Admin ürün muafiyeti (oturumlu kurucu hesabı için en olası)**

```555:579:lib/tezgah/quota.ts
function unlimitedSnapshot(...) {
  return snapshot({ remaining: 1, limit: 1, unlimited: true, lane: "free", ... });
}
function adminBypassSnapshot(poolKey) {
  return snapshot({
    remaining: 1,
    limit: 1,
    used: 0,
    lane: "admin",
    unlimited: true,
    ...
  });
}
```

`peek` / `consume` Super Admin’de sayaç düşürmez (`quota.ts` 637–638, 812–814; `tests/tezgah/admin-bypass.test.ts` 97–105).  
Rozet üretimi `lane === "admin"` ve `unlimited` **dilini bilmez**: `tezgahPoolQuotaLineForLane` yalnız `pro` ve havuz türüne bakar (`catalog.ts` 948–961). Sonuç: sınırsız hak `"Kalan üretim hakkı: 1 / 1"` olarak basılır.  
`TEZGAH_UNLIMITED_QUOTA_LINE` (`"Sınırsız — hak düşmez"`) yalnız `local` havuza gider.

Üretim sonrası istemci `line` / `lane` / `unlimited` alanlarını **düşürür** (`workbench.tsx` 2174–2178: yalnız `remaining`, `limit`, `guest`). Rozet yeniden `tezgahToolQuotaLineForLane(proposal, 1, 1, undefined, false)` → yine `1 / 1`.

**B) Tekil kredi hattı (`lane: "credit"`)**

Aylık 30 (veya Pro 500) bitince kalan paketli kredi:

```742:755:lib/tezgah/quota.ts
        remaining: credit.remaining,
        limit: credit.remaining,  // tavan = kalan kredi
```

1 kredi kaldıysa gösterim **1 / 1** olur; paket boyutu (10) görünmez. Dil yine `tezgahQuotaLine`’dır (kredi «paket» cümlesi yok).

**C) Olmayan yorumlar**

- Ücretsiz üyenin 29 üretimden sonra 1 kalması → **`1 / 30`**, `1 / 1` değil (`limit` taban 30 + devir).
- Tetkik ömür boyu 1 → cümle «analiz hakkın».
- Şablon `dukkan`/`mobil` GET kısa yolu `remaining: 1, limit: 1` döner ama `line` `"Önizleme ücretsiz · indirme 1 hak/kredi"` (`quota/route.ts` 51–66). Proposal bu havuzda değil.

**Tespit:** Ekran görüntüsündeki oturumlu `1 / 1`, aylık 30 kuralının bozulması değil; **admin bypass sayacının 1/1 yer tutucusu** veya **kredi hattında `limit = remaining`** gösterim hatası/yanılsamasıdır. Ücretsiz vatandaşta proposal rozeti `Kalan üretim hakkı: 30 / 30` (veya 29/30…) olmalıdır.

---

## 5. İyileştirme önerileri (öncelik sırası)

Tedavi uygulanmaz; sıra ürün etkisine göredir.

### P0 — Huni ve dürüst sayaç

1. **Tek «başlangıç aracı» kararı.** Ana sayfa amiral gemisi `tetkik`/`dukkan` ise hub `TEZGAH_DESK_DEFAULT` ve kayıt `?tool=proposal` ya onlara çekilir ya hero/CTA teklifi amiral yapar. Üç giriş üç varsayılan bırakılmaz.
2. **Kota rozeti.** `lane === "admin"` / `unlimited` → `"Sınırsız — hak düşmez"`. `lane === "credit"` → `"Tekil kredi · kalan N"` (`limit = remaining` yanılsaması kalkar). İstemci generate sonrası `lane`/`unlimited`/`line` korur.

### P1 — Ticari form (Türkiye B2B)

3. Alan seti: teklif veren unvan, müşteri unvanı, bütçe aralığı (opsiyonel), teslim süresi, geçerlilik (ör. 14 gün), ton, KDV notu. `expertise` tavanı 80 → 200–300.
4. Etiket: «Bu teklif kime gidiyor?» → «Belge türü». Alıcı persona ayrı select (KOBİ sahibi / satın alma / kamu / ajans alt yüklenici).
5. «Örnekle doldur»: fırın vitrini yerine (a) ajans web/yazılım teklifi, (b) sahada keşif + taahhüt, (c) danışmanlık aylık retainer — üç senaryo.
6. İstemci `maxLength` ve `fieldIssue` sunucu şemasıyla hizalansın; 400 «kısa ve net» yerine alan adı.

### P2 — Motor ve teslim kalitesi

7. Teklif için `textDeep` / daha yüksek token (şartname modunda); lite yalnız `summary` için.
8. Yapısal çıktı (JSON → antetli şablon): taraflar, kalem tablosu, iş-zaman, ödeme, kapsam dışı, imza. Markdown serbest metin müşteri PDF’i olmasın.
9. Fiyat kalkanı kalsın; kullanıcı bütçe yazmazsa model **«Fiyat keşif sonrası / şu aralıkta teklif edilir»** iskeleti kullansın, rakam uydurmasın.
10. Müşteriye giden PDF/Word’den platform imzası ayrılsın (iç arşivde kalsın); antet kullanıcı unvanından.

### P3 — Handoff ve dönüşüm

11. **Revize:** «Daha resmi yap / fiyat kalemi ekle / 1 sayfaya indir» — hak politikası net.
12. WhatsApp (`api.whatsapp.com/send?text=`) ve e-posta paylaşımı.
13. Kapsam siteden bahsediyorsa `dukkan`/`mobil` köprüsü (örnek fırın senaryosunun gerçek devamı).
14. Çift YetkinCV CTA sadeleşsin; hibe/kurumsal köprüleri ikincil kalsın, birincil aksiyon «gönder / indir / revize» olsun.

### P4 — Prompt persona

15. «Freelancer teklif yazarı» → «Türkiye B2B hizmet teklifi yazarı (KOBİ, ajans, taahhüt)». Kullanıcı promptuna unvan, alıcı, bütçe, süre, ton enjekte edilsin.

---

## 6. Tespit özeti (tek bakış)

| Soru | Kanıtlı cevap |
|---|---|
| Neden varsayılan? | `TEZGAH_DESK_DEFAULT = "proposal"` + kayıt «ilk değer» hunisi (B-03). Rozet `TEZGAH_START_TOOL` eşitliğinden. |
| Ana sayfa çelişkisi? | Hero/bench amiral: `tetkik` + `dukkan`. Hub/kayıt/rehber: `proposal`. |
| Form yeter mi? | Hayır. Üç alan; bütçe/süre/unvan/ton yok; etiket belge tipini «kime» diye sorar; örnek fırın sitesi. |
| Motor ağır mı? | Hayır. `LITE_STREAM` + `textEasy` (`gemini-3.5-flash-lite`), 1600 token, freelancer persona, fiyat uydurma yasağı. |
| Müşteriye gönderilir mi? | Taslak evet, ticari belge hayır — kaşe, KDV, ödeme, antet, revizyon yok; platform imzası var. |
| Sonraki aksiyon? | Kopyala, md/txt, Word, PDF, CV, hibe, kurumsal. WhatsApp/e-posta/revize/dukkan aktarımı yok. |
| 1 / 1? | Aylık 30 değil. Admin bypass yer tutucu (`remaining/limit = 1`, aslında sınırsız) veya kredi hattında `limit = remaining`. |

Bu belge tedavi listesi değildir; P0–P4 uygulama sırası ayrı tedavi raporuna bırakılır.
