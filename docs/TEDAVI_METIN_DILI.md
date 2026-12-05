# Tedavi — metin dili

Teşhis: `docs/TESHIS_METIN_DILI.md` §5 (dalgalar 0–5).
Bu tur yerel çalışma ağacındadır. Push yok. Vercel yok.

Tek hitap `sen`. Savunma kalıbı ve iç jargon kullanıcı metninden çıktı.
Anlam tersine çevrilmedi: “ayrı kart değildir” gibi bir olumsuz, olumsuza çevrilmedi; işlevi söyleyen cümle yazıldı.

## Doğrulama (5 Aralık 2026, sırayla)

| Komut | Sonuç |
|---|---|
| `npx tsc --noEmit` | çıkış 0, tip hatası yok |
| `npm run verify:sen-axis` | `verify:sen-axis OK — 919 dosya, 46 kök kalıp + ekli biçim … lib/rehber + lib/career + lib/commerce; 410 sen-voice hariç.` |
| `npm run verify:copy-tone` | `verify:copy-tone OK — 493 dosya, 0 hata, 0 uzun cümle uyarısı (ALLOW dışında).` |
| `npx eslint .` | çıkış 0 |
| `npx vitest run` | `Test Files  445 passed (445)` · `Tests  2784 passed (2784)` · 242.25s |

İlk tam `vitest` turunda 27 test, eski cümle kilidine takıldı. Aynı dosyalardaki sonraki kilitler ikinci turda 7 test daha kırdı. Testler yeni metne çekildi; ürün cümlesi eski savunma / `siz` / jargona geri alınmadı. Üçüncü tam tur 0 hata.

## Dalga 0–1 — sözleşme ve kapı

Yeni dosyalar:

- `lib/copy/tone-contract.ts` — `TONE_ADDRESS = "sen"`, `DEFENSE_PATTERNS`, `FAQ_REFUSAL_PREFIX = "Hayır."`, `BANNED_JARGON_TERMS`, `ASSISTANT_BANNED_TERMS`, `MAX_SENTENCE_WORDS = 25`, `TONE_ALLOW_PATHS`, `formatAssistantBannedTerms()`.
- `scripts/verify-copy-tone.ts` — kullanıcı dizesi ve JSX metni. Savunma ve `Hayır.` hata. 25 kelimeden uzun cümle uyarı (bu turda 0 uyarı, çıkış 0).

`scripts/verify-sen-axis.ts` artık `lib/rehber`, `lib/career`, `lib/commerce` tarar. `siz` ekleri kelime sınırlıdır: `sizin|size|sizi|sizden` ve `(nız|niz|nuz|nüz|yınız|yiniz|unuz|ünüz|ınız|iniz)`. Yalnız dize ve JSX metni okunur. `yalnız`, `deniz` (Karadeniz / Akdeniz), `henüz`, `…kronize` yanlış pozitif değildir. JSX `size=` ve kod kimliği `size` hitap sayılmaz.

`package.json`:

- `"verify:copy-tone": "tsx scripts/verify-copy-tone.ts"`
- `verify:grep-seals` sonuna `npm run verify:copy-tone` eklendi.
- `verify:prebuild` bu iki kapıyı içermez.

Asistan sistem promptu yasak listeyi `formatAssistantBannedTerms()` ile sözleşmeden okur. Promptun geri kalanı (yerine konacak adlar, olgu şablonları, `/vize` yolu) durur.

## Dalga 2 — hitap

`lib/rehber/workflows.ts` tek ses: `sen`. `/rehber` ipuçları, örnek önizlemeler ve kurumsal adımlar buna çekildi. Cüzdan iadesi, tetkik raporu, kamu formlar ve auth sıfırlama metni aynı hitaptadır.

Deneme dürüstlük cümlesi tek evde kaldı: `lib/pricing/trial-copy.ts` `TRIAL_HONESTY_LINE`. Rehber adım 0 bunu okur. Metin VKN/TCKN ve “İptal dönem sonunda”yı tutar; “iade taahhüdü değildir” / “yazılmaz” yok.

## Dalga 3 — savunma ve `Hayır.`

Kart, SSS, hibe ve fiyat metinlerinde “değildir / yazılmaz / basılmaz / uydurulmaz / yerine geçmez” ve `Hayır.` ile açılan cevaplar, işlevi söyleyen cümleye indi.

Örnekler:

- YetkinCV mikro: “Puanı uygulamalı test belirler.”
- E-ticaret karşılaştırma başlığı: “Trendyol, Hepsiburada, Amazon TR ve N11 tek panelde”.
- Stok yazma yolu: “Stok güncellemesi bu yolda kapalı.”
- Ödeme kapalı bandı: “Ödeme modülü kapalı; bu iş için para hareketi oluşmaz.”
- Şifre sıfırlama: hesap varlığını doğrulayan cümle kalktı. Dürüstlük “Hesap yoksa ileti gelmez.” ve genel “bağlantı yola çıktı” cümlesinde durur.
- SMTP: “E-posta servisi şu an kapalı. Destek ekibine yaz.”

## Dalga 4–5 — jargon, emir, uzun cümle

Görünen adlar sadeleşti. Yol ve makine simgesi durdu.

| Eski görünen ad | Yeni |
|---|---|
| katalog | liste / program listesi |
| Katalog tavanı | Program üst limiti |
| mühür / mühürlü | onay / onaylı / belge |
| sicil (ürün dili) | kayıt |
| vize (etiket) | Doğrulanmış Rozet |
| SHA-256 (kullanıcı cümlesi) | doğrulama kodu |
| sunucudaki vaka testi | uygulamalı test |

Sözlük URL’leri değişmedi: `vize` ve `vize-muhru` slug’ları durur. `/vize` rota yolu durur.

Uzun cümle kuralı bu turda uyarıdır ve 0 uyarı verdi.

## Kapının bilerek görmezden geldiği simgeler

Bunlar kullanıcı cümlesi değildir; testler de kilitler:

- modül yolu (`@/`, `./`, `node:`)
- dosya adı (`pazaryeri-katalog.csv` ve aynı kökün docx/pdf’i)
- noktalı olay kimliği (`career.vize.hit`)
- çekirdek yankısı `DATABASE_URL tanımlı değil.`
- prompt başlığı `görsel brif` / `### Görsel brif` (`lib/tezgah/reklam/guard.ts` bu başlığı ayrıştırır)
- küçük harf rota slug’ı (`vize`, `vize-muhru`)

## Korunanlar (§5.4)

| Dosya | Ne kaldı |
|---|---|
| `lib/copy/legal-launch.ts` | Sözleşme gövdesi. Yalnız vitrin cümlesi değişti: “Üç ilke: gerçek veri, ölçülmüş sayaç, KDV dahil tek tutar.” `sen-axis` ve `copy-tone` için dokunulmaz. |
| `lib/copy/junior-guardian-notice.ts` | Mühürlü KVKK. Dokunulmadı. |
| `lib/tezgah/**/prompts.ts` | Model talimatı. Dokunulmadı. |
| `lib/copy/sen-voice/assistant.ts` | Sistem promptu durur. Yalnız yasak liste sözleşmeden gelir. |
| `lib/yetkinhibe/grant-project-notes.ts` | “Bu dosya resmî başvuru veya uygunluk kararı değildir.” durur. `tests/tezgah/surface.test.ts` aynı cümleyi kilitler. |
| `archived/**` | Canlı değil. Taranmadı, yazılmadı. |
| Junior ders ve akademi müfredatı | Mühürlü içerik. Yeniden yazılmadı. |

Yayınlanan teklif kapısı cümlesi, kapı ile aynı metne çekildi: `RAIL_V1_LISTING_VISA_DENIED` ve `LISTING_ACCESS_VISA_DENIED` artık “Nitelikli ilana teklif için geçerli akademi sertifikası gerekir.” Dron yüzeyi bu zarfı basar.

## Kapsam

`git diff --stat`: 182 izlenen dosya, +983 / −817.
İzlenmeyen yeniler: `lib/copy/tone-contract.ts`, `scripts/verify-copy-tone.ts`, bu rapor.

Dağılım: kamu sayfalar, rehber, tezgâh, hibe, kariyer, ticaret, `sen-voice`, fiyat vitrini, sen-axis kapısı, ve bu metinlere kilitli vitest dosyaları.
