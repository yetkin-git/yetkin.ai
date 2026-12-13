# 1. Tezgâh — Müşteri Teklif Yazıcı (`proposal`) — Tedavi Raporu

**Proje:** yetkin.ai  
**Aşama:** Tedavi (kod uygulandı)  
**Tarih:** 2026-12-13  
**Kaynak tespit:** `docs/05-tezgah-proposal-tespit.md`  
**Kapsam:** P0 huni hizası, P0 dürüst kota rozeti, P1 B2B form, P2 motor/persona/müşteri belgesi, P3 paylaşım ve CTA sadeleştirme.  
**Korunan kapılar:** `applyPriceShield`, kota consume/refund, `auth = "public"` üretim ucu, verify komutları.

---

## 1. Ana Sayfa ↔ Tezgâh Hub (P0)

**Karar:** Üç giriş tek amiral gemisine çekildi. Ana sayfa birincil CTA zaten `tetkik` (Web Site Analizi) idi; hub varsayılanı ve kayıt sonrası ilk değer aynı araca indi.

| Nokta | Önce | Sonra |
|---|---|---|
| `TEZGAH_DESK_DEFAULT` | `"proposal"` | `"tetkik"` |
| `TEZGAH_START_TOOL` | varsayılan = teklif | varsayılan = tetkik (`desk-groups.ts`) |
| `TEZGAH_START_LINE` | müşteriye teklif | Web Site Analizi / site adresi |
| Hub grup sırası | Satış önce; tetkik Web grubunun sonunda | Web grubu önce; `tetkik` grubun başında |
| Kayıt `ilk` | `/tezgah?tool=proposal&ilk=1` | `/tezgah?tool=tetkik&ilk=1` |
| `?ilk=1` şerit | teklif vaadi | analiz vaadi (`Analizi Başlat`) |

Boş `/tezgah` ve tanınmayan `?tool=` artık Web Site Analizi açar. `?tool=proposal` derin bağlantısı durur; kariyer koçu / rehber teklif hunileri bilinçli olarak teklifte kaldı (hedefe özel, hub varsayılanı değil).

**Dosyalar:** `lib/tezgah/catalog.ts`, `lib/tezgah/desk-groups.ts`, `lib/kernel/auth/redirects.ts`, `app/tezgah/page.tsx`, `tests/tezgah/tool-query.test.ts`, `tests/kernel/auth-callback-redirects.test.ts`, `tests/kernel/contextual-bridge-seed.test.ts`.

---

## 2. Dürüst kota rozeti (P0)

`tezgahPoolQuotaLineForLane` artık `lane` ve `unlimited` dilini bilir. `remaining/limit = 1` yer tutucusu basılmaz.

| Koşul | Rozet |
|---|---|
| `lane === "admin"` | `Sınırsız — yönetici erişimi` |
| `unlimited === true` (admin değil) | `Sınırsız — hak düşmez` |
| `lane === "credit"` | `Tekil kredi · kalan ${remaining}` |
| `lane === "pro"` | mevcut 30 günlük paket dili (değişmedi) |
| üye `lite` | `Kalan üretim hakkı: N / limit` (ör. 30/30) |

`GET /api/tezgah/quota` `unlimited` bayrağını satıra geçirir. `POST /api/tezgah/generate` yanıtına `lane` ve `unlimited` eklendi. Workbench `mergeQuotaPatch` üretim sonrası bu alanları ezmez; `line` kalan değişince yeniden hesaplanır.

**Dosyalar:** `lib/tezgah/catalog.ts`, `lib/tezgah/engine.ts`, `app/api/tezgah/generate/route.ts`, `app/api/tezgah/quota/route.ts`, `components/tezgah/workbench.tsx`, `tests/tezgah/quota.test.ts`.

---

## 3. Türkiye B2B form ve örnek (P1)

Katalog `proposal` alanları:

- `deliveryMode` etiketi **Belge türü** (eski «Bu teklif kime gidiyor?» düştü).
- Opsiyonel: `senderCompany`, `clientCompany`, `budgetOrTimeline`.
- `expertise` tavanı **250** karakter (`TEZGAH_PROPOSAL_FIELD_LIMITS` — istemci `maxLength` / `fieldIssue` ile sunucu şeması birebir).
- `jobPost` istemcide de 2–1500; taşınca alan adlı uyarı.

«Örnekle doldur» fırın vitrini yerine Kayseri KOBİ B2B e-ticaret + ERP entegrasyonu (180.000 TL + KDV, 6 hafta).

**Dosyalar:** `lib/tezgah/catalog.ts`, `lib/tezgah/schema.ts`, `lib/tezgah/examples.ts`, `components/tezgah/workbench.tsx`.

---

## 4. Motor, persona, müşteri belgesi (P2)

- Sistem personası: **Türkiye B2B ticari teklif ve proje kapsam uzmanı (KOBİ, ajans ve kurumsal hizmetler)**.
- Kullanıcı promptuna unvan, müşteri firma, bütçe/süre enjekte edilir.
- Tutar yoksa: **«Fiyatlandırma keşif toplantısı sonrası netleştirilecektir»**; boş/kırık tablo yasak.
- `applyPriceShield` durur; izinli kaynak `jobPost + expertise + firma + bütçe` satırlarıdır (kullanıcının yazdığı tutar korunur, uydurma ₺ düşer).
- `withTezgahDeliverySignature` iç arşiv/önizleme markdown'ında kalır.
- Word/PDF (`buildProposalDocx` / `buildProposalPdf`) `stripTezgahDeliverySignature` ile müşteri belgesinden platform cümlesini söker.

**Dosyalar:** `lib/tezgah/prompts.ts`, `lib/tezgah/engine.ts`, `lib/tezgah/delivery-signature.ts`, `lib/tezgah/proposal/document.ts`.

---

## 5. WhatsApp / e-posta ve CTA (P3)

Teklif çıktısında indirme düğmelerinin yanında:

- **WhatsApp ile Gönder** — `https://wa.me/?text=` (imzasız özet, 1200 karakter tavan).
- **E-posta ile Gönder** — `mailto:?subject=&body=`.

YetkinCV çift CTA: teklifte alt `TezgahOutputBridge` (YetkinCV ile Doğrula) basılmaz; oturumlu kullanıcıda tek portföy düğmesi + hibe/kurumsal köprüleri ikincil sırada kalır. Birincil aksiyon indirme ve müşteriye göndermedir.

**Dosyalar:** `lib/tezgah/proposal/share.ts`, `components/tezgah/workbench.tsx`.

---

## 6. Doğrulama

Komutlar 2026-12-13, çalışma dizini repo kökü:

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | **exit 0** |
| `npm run verify:sen-axis` | **exit 0** — 1042 dosya |
| `npm run verify:copy-tone` | **exit 0** — 581 dosya, 0 hata |
| `npx vitest run tests/tezgah/` | **exit 0** — 49 dosya, **345** test |

Kilit testler: `tests/tezgah/tool-query.test.ts` (varsayılan `tetkik`), `tests/tezgah/quota.test.ts` (admin/sınırsız/kredi rozeti), `tests/tezgah/proposal-station.test.ts` (şema 250, B2B persona, Word imzasız, WhatsApp/mailto), `tests/kernel/auth-callback-redirects.test.ts` (`?tool=tetkik&ilk=1`).

Not: `proposal-station` UI kilidindeki `upgrade-card` «Her ayın 1» cümlesi kartta artık yoktu; kilit mevcut «Otomatik yenileme yok» diline çekildi (kota yenileme metni katalogda durur).

---

## 7. Bilinçli olarak bu turda yapılmayanlar (tespit P2/P3 kalanı)

Tedavi maddesi 1–6 tam; rapordaki daha geniş P2/P4 listesinden şunlar **kapsam dışı** bırakıldı:

- Teklif model yuvasını `textDeep` / token tavanını yükseltmek.
- JSON yapısal çıktı + antetli şablon.
- Revize sohbeti, dukkan aktarım köprüsü, alıcı persona select, KDV/ödeme planı alanları.

Fiyat kalkanı ve kota kapısı gevşetilmedi.
