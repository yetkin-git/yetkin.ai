# 16. V2 Halka 3 — YetkinCV Aday ↔ Kurumsal İşveren Çift Taraflı Ağı & İşlem Bildirimleri — Tespit Raporu

**Proje:** yetkin.ai  
**Aşama:** Tespit (kod değişikliği yok) — **İkinci Dövme / V2 Muhkemleştirme · Halka 3**  
**Tarih:** 2026-12-14  
**Rol:** Baş Mimarı + Ürün Yöneticisi + Pazar Yeri (Marketplace) Sistem Uzmanı  
**Kapsam:** Aday ↔ işveren etkileşim döngüsü; soğuk başlangıç (`k=5`) + açık ilan başvurusu; işlem e-postaları / bildirim altyapısı.  
**Önceki zincir:** `docs/14-v2-halka1-*` (giriş/dönüşüm), `docs/15-v2-halka2-*` (Tezgâh Sitelerim). Bu belge yeni halkayı açar; önceki tedavileri kopyalamaz.  
**Sınır:** Canlı env / prod DB / gerçek SMTP/Resend gönderimi yok. Bulgular yalnız kaynak kod + mevcut test sözleşmelerine dayanır. Satır numaraları denetim anındaki dosya hâline göredir.

---

## 0. Yöntem

| Terim | Anlam |
|---|---|
| **Kırık** | Çift taraflı ağın bir ucu yazılır, diğer uç hiç görünmez veya yanlış vaat edilir |
| **Tek yön** | Kayıt oluşur ama karşı tarafa e-posta / kokpit durumu / iletişim paylaşımı gitmez |
| **Dürüst atlama** | Mail yapılandırması yoksa log + `skipped`/`unconfigured`; nakit yolu durmaz (bilinçli) |
| **Sessiz yutma** | Kullanıcıya «gönderildi» hissi verilir; mail yok / hata yutulur / return değeri okunmaz |
| **P0** | Marketplace döngüsünü gelir veya güven olarak kıran boşluk |
| **P1** | Sık yolda sürtünme; destek / «sistem çalışmıyor» algısı |
| **P2** | Soğuk başlangıç / dil / kokpit parlatma |

### Yol düzeltmesi (beklenen → gerçek)

| Beklenen | Gerçek |
|---|---|
| `/api/kurumsal/davet` | `POST /api/kurumsal/ilanlar/[id]/davet` |
| `/ilanlar` kamu dizin | `/ilan` + `/ilan/[slug]` |
| `lib/kernel/mail/**`, `lib/email/**` | **Yok.** Canlı: `lib/kernel/auth/confirmation-mail.ts` (Resend/SMTP), `lib/kernel/notice/**` (SMTP vatandaş), `lib/tezgah/guest-claim-mail.ts` |
| Kokpitte vitrin eşleştirme | **Yok.** `/kurumsal/ilanlar` yalnız kendi ilan başvurularını listeler |

---

## 1. Aday ↔ İşveren uçtan uca etkileşim döngüsü

### 1.1 Mutlu yol — iki ayrı boru (birleşik ağ değil)

Kodda **tek bir «eşleştir → davet → yanıt → iletişim paylaş»** borusu yok. İki paralel yüzey var:

```
A) Açık ilan borusu (kurumsal screening)
   İşveren: /kurumsal/ilanlar → POST /api/kurumsal/ilanlar → applyPath=/ilan/{slug}
   Aday:    /ilan/{slug} → POST /api/ilan/{slug}/basvuru → sınav → puan/band
   İşveren: kokpit kısa listesi → POST .../davet → CareerContactRequest satırı
   Aday:    /career → InterviewInvitePanel → POST /api/career/interview

B) Kamu kartı borusu (vitrin /vize)
   Aday:    sınav ≥ baraj + ücretli yayın → /vize/{hash} + (k≥5 ise) /career/vitrin
   İşveren: vitrin/kart → TalentContactForm → POST /api/career/contact
   Aday:    aynı InterviewInvitePanel (aynı CareerContactRequest tablosu)
```

**Kanıt — yayın kapısı:** `lib/career/yetkincv-publication.ts` L11–31: sınav/mühür ücretsiz; kamu kartı + dizin görünürlüğü ücretli `sealedPublication` + puan ≥ baraj.

**Kanıt — kamu kartı yolu:** `app/(public)/vize/[id]/page.tsx` (iletişim `contactOptIn`); form `components/career/talent-contact-form.tsx` L70–76 → `/api/career/contact`.

**Kanıt — ilan yolu:** `createKurumsalJobPosting` → `applyPath: /ilan/{slug}` (`lib/sales/kurumsal-screening-load.ts` L277); kokpit `app/(kernel)/kurumsal/ilanlar/page.tsx` + `components/kurumsal/screening-cockpit.tsx`.

### 1.2 İşveren kokpitte «yayınlı adayı» nasıl buluyor?

**Bulmaz.** `/kurumsal/ilanlar` `loadOwnerKurumsalBoard` ile yalnız `ownerUserId` ilanlarını ve o ilanların `applications` satırlarını çeker (`kurumsal-screening-load.ts` L352–466). Vitrin / mühür hash / şehir × dikey eşleştirme **yok**.

Yayınlı YetkinCV’nin kokpitteki tek izi: başvurmuş adayın `candidateUserId` üzerinden **serbest** mühür skoru (`freeYetkinScore`, L415–449, UI L798–800). Bu skor kısa liste sıralamasına **girmez**; sıralama ilan sınavının `weightedScore` değerine bağlıdır (`rankJobApplications`).

Davet düğmesi yalnız `invitable: Boolean(row.candidateUserId)` iken (`L449`, cockpit L821–829). Harici vitrin adayı için yol: kamu kartı → iletişim formu (boru B).

| Beklenti | Kod | Verdict |
|---|---|---|
| Kokpitte vitrin adayı ara / eşleştir | Yok | **P0 ürün boşluğu** |
| Başvuranı puanla sırala | Var (`weightedScore` + band) | Sağlam |
| «Görüşmeye çağır» | `inviteKurumsalApplicant` | Kayıt var, mail yok |

### 1.3 Davet / mesaj → adaya e-posta gidiyor mu?

**Hayır. Her iki yazma yolu da yalnız DB satırı açar; adaya e-posta yok.**

| Tetik | Dosya | Ne yapar | Mail |
|---|---|---|---|
| Kamu kartı mesajı | `app/api/career/contact/route.ts` L76–86 | `careerContactRequest.create` → `{ accepted: true }` | **Yok** (dosyada mail import’u yok) |
| Kokpit daveti | `inviteKurumsalApplicant` L1064–1119 | Aynı tablo; `message` içine `/ilan/{slug}` marker | **Yok** |
| Aday listesi | `listInterviewInvitesForTalent` L40–49 | `findMany` where `talentUserId` | — |
| Aday UI | `app/career/page.tsx` L188, L267 + `interview-invite-panel.tsx` | Yalnız `/career` açılınca | — |

Sonuç: aday daveti/mesajı **yalnız `/career` sayfasına girerse** görür. Push / e-posta / Inngest kuyruğu yok. Marketplace’te «tesadüfen panele girme» = **ölü döngü**.

Ayrıca `inviteKurumsalApplicant` `contactOptInAt` kontrol etmez (contact rotası L69–75 eder). Kokpit daveti rıza kapısından geçer; kamu mesajı geçmez — tutarsızlık **P1**.

### 1.4 Aday kabul/ret → işveren kokpitte ne görür?

**Yanıt durumu kokpite yansımaz. İşverene e-posta yok. Kamu kartı yolunda aday e-postası hiç paylaşılmaz.**

1. Aday `POST /api/career/interview` → `respondToInterviewInvite` status `ACCEPTED|DECLINED` + `respondedAt` yazar (`interview-invite.ts` L52–76). Mail yok.
2. Kokpit `invited` bayrağı: aynı `requesterEmail` + `message.includes(/ilan/{slug})` (`kurumsal-screening-load.ts` L408–440). **Status alanı okunmaz.**
3. UI: `row.invited ? "Görüşmeye çağrıldı" : "Görüşmeye çağır"` (`screening-cockpit.tsx` L825–828). Kabul/ret / yanıt zamanı **yok**.
4. İlan yolunda işveren zaten başvuru e-postasını görür (`candidateEmail`, L776–777) — «rıza sonrası paylaşım» semantiği burada gereksiz; bilgi önceden var.
5. Vitrin/contact yolunda: aday paneli işveren e-postasını **PENDING iken bile** gösterir (`interview-invite-panel.tsx` L76; `toView` L28–37). Aday kabul etse bile sistem işverene aday e-postasını **yazmaz** (test sözleşmesi: `hibe-and-interview.test.ts` L59–63). El sıkışma = adayın manuel e-posta atması.

| Adım | Aday tarafı | İşveren tarafı | Verdict |
|---|---|---|---|
| Davet kaydı | `/career`’de görünür (mail yok) | «Görüşmeye çağrıldı» | Tek yön bildirim **P0** |
| Kabul/ret | Panel güncellenir | Kokpit değişmez | Geri kanal **P0 kırık** |
| İletişim paylaşımı (ilan) | — | E-posta zaten var | OK (yan etki) |
| İletişim paylaşımı (vitrin) | İşveren e-postasını görür | Aday e-postası asla gelmez | **P1** el sıkışma soğuk |

---

## 2. Soğuk başlangıç (`k=5`) ve açık ilan başvurusu

### 2.1 `TALENT_DIRECTORY_K_MIN = 5`

- Sabit: `lib/career/k-anonymity.ts` L7; gevşetilemez (`assertKMin` L21–24).
- Uygulama: `projectTalentDirectory` filtre sonrası küme `< kMin` ise `empty` + `threshold` (`talent-directory.ts` L334–357).
- Yükleme: yalnız `sealedPublication: true` ve `score >= YETKINCV_PASS_SCORE` (`talent-directory-load.ts` L77–82).
- Kamu boş durum: «Henüz yayınlanmış profil yok… aynı grupta en az 5…» (`TALENT_DIRECTORY_EMPTY_MESSAGE` L28–29; vitrin UI L155–169).
- Aday dürüstlük notu: kişisel `/vize` anında aktif; dizin k=5 ister (`CAREER_DIRECTORY_LISTING_NOTE` L26–27; `yetkincv-card.tsx` / `merit-seal-band.tsx`).

**İşveren deneyimi (k < 5):** `/career/vitrin` filtreli dilimde kart yok; CTA «Sınava gir» + «Açık Kurumsal İlanları İncele» (`/ilan`). Doğrudan hash biliniyorsa `/vize/{hash}` çalışır. Kokpit vitrinden bağımsız — soğuk dizin **ilan borusunu kilitlemez**.

**Aday deneyimi:** Ücretli yayın + kişisel kart açılır; dizin «görünmez» kalabilir. Boş mesaj «hiç profil yok» der; «bu filtrede eşik altı» ayrımı kamu metninde zayıf → **P2 dil**.

**Ek sürtünme:** İl filtresi `careerCv.city` ile eşleşir (`talent-directory-load.ts` L104–130). Şehir yazılmamış yayınlı profiller il filtresinde kaybolur → soğuk başlangıcı uzatır (**P2**).

### 2.2 Açık ilan → kısa liste (puan / alt beceri)

Mutlu yol kanıtı:

1. İlan: `criteriaWeights` + `minScore` + `shortlistLimit` (`createKurumsalJobPosting` L258–277).
2. Başvuru: `POST /api/ilan/[slug]/basvuru` → `startKurumsalJobExam` — oturum e-postası doğrulanmış olmalı (`L581–593`); YetkinCV sitting açılır; skor bu kapıda yazılmaz (`basvuru/route.ts` L11).
3. Sınav bitince: `submitKurumsalJobExam` → `sealYetkinCvSitting` → `skillScores` + `weightedScreeningScore` → `status: TESTED` → `persistBands` (`L728–754`, `L496–539`).
4. Band: `SHORTLISTED` / `QUALIFIED_NOT_SHORTLISTED` / `REJECTED` (`statusForBand` L128–135; `rankJobApplications`).
5. Kokpit: ağırlıklı puan + `skillLine` + band etiketi (`screening-cockpit.tsx` L759–815).

**Serbest (vitrin) YetkinCV puanı otomatik kısa listeye «düşmez».** Başvuru, ilanın dikeyindeki **screening** oturumunu (`role: "corporate"`, L67) zorunlu kılar. `freeYetkinScore` yalnız bilgilendirme satırıdır (L798–800; proof cümlesi L1204–1205).

Yeni başvuruda işverene mail denemesi var: `notifyEmployerNewApplication` (`L671–675`, L974–993) — aşağı §3. Adaya «kısa listedesin» maili yok; aday `/career` uygulama kartlarından görür (`application-status.ts`).

| Soru | Cevap | Verdict |
|---|---|---|
| Apply path nedir? | `/ilan/{slug}` | OK |
| Alt beceri ağırlıkları kısa listede mi? | Evet, sınav sonrası `weightedScore` + `skillScores` | OK |
| Serbest YetkinCV otomatik shortlist? | Hayır; ayrı sınav | Bilinçli ayrım (dil net) |
| Adaya shortlist maili? | Yok | **P1** (davet mailsizliği ile aynı aile) |

---

## 3. İşlem e-postaları ve bildirim altyapısı

### 3.1 Sağlayıcı haritası

`lib/kernel/mail/**` ve `lib/email/**` **yok**. Gerçek katmanlar:

| Kanal | Modül | Sağlayıcı | Tipik olaylar |
|---|---|---|---|
| Auth HTML | `lib/kernel/auth/confirmation-mail.ts` + `auth-mail-config.ts` | **Resend** (`AUTH_RESEND_API_KEY` + from) önce; yoksa **AUTH/NOTICE SMTP** | Kayıt doğrulama hook (`app/api/(kernel)/auth/hooks/send-email/route.ts`), destek/outbound, **işveren yeni başvuru** |
| Vatandaş notice | `lib/kernel/notice/mail.ts` + `smtp.ts` + `emit.ts` | **Yalnız NOTICE SMTP** (Resend yok; L36–37 emit) | Freelancer/escrow/bid, e-ticaret daily brief |
| Misafir Pro claim | `lib/tezgah/guest-claim-mail.ts` | NOTICE SMTP | `/claim/[token]` bağlantısı |
| Akademi makbuzu | `lib/kernel/notice/academy-receipt-mail.ts` | NOTICE SMTP | Kurs settlement |
| Genel ödeme log | `emitTransactionNotice` (`transaction-notice.ts` L29–44) | **E-posta yok** — yalnız yapılandırılmış log | `wallet_cleared` / `product_paid` |

### 3.2 Kritik olay × mail gerçeği

| Olay | Mail var mı? | Başarısızlık davranışı |
|---|---|---|
| Kayıt doğrulama | Evet (hook → `sendAuthHtmlMail`) | `unconfigured` / send fail → **503** + log (`send-email/route.ts` L74–95). Sessiz değil. |
| Misafir Pro `/claim/[token]` | Evet (SMTP) | SMTP yok → `skipped` + `tezgah.guest.claim_mail_skipped` warn (`guest-claim-mail.ts` L81–91). Nakit durmaz. Lease ile retry (`guest-claim-delivery.ts`). |
| Akademi makbuzu | Evet (SMTP) | SMTP yok → dürüst `skipped` log; taşıma hatası throw (çağıran/Inngest) (`academy-receipt-mail.ts` L22–23, L118–130) |
| Genel `product_paid` / cüzdan CLEARED | **Hayır** (yalnız log) | Kullanıcı «ödeme onay maili» beklemesin → **P1 vaat boşluğu** (akademi/claim hariç) |
| Yeni kurumsal başvuru → işveren | Deneme var (`notifyEmployerNewApplication`) | `sendAuthHtmlMail` `unconfigured` döner; **return okunmaz**. Outer `try/catch` boş (`L671–675`) → SMTP/Resend hatası da başvuru yolunu kırmaz; işveren habersiz kalabilir → **dürüst atlama + sessiz yutma karışımı (P1)** |
| Mülakat daveti → aday | **Yok** | — |
| Kamu kartı mesajı → aday | **Yok** | UI «Talebin alındı» (`talent-contact-form.tsx` L91–95) → alıcı tarafı kör (**P0**) |
| Davet kabul/ret → işveren | **Yok** | — |
| Shortlist band değişimi → aday | **Yok** | Panel içi kart |

### 3.3 Silent drop risk özeti

| Risk | Kanıt | Seviye |
|---|---|---|
| Auth hook yapılandırılmamış | 503; kayıt tamamlanmaz algısı | Kontrollü (dürüst) |
| NOTICE SMTP boş | Claim / akademi / citizen notice atlanır; log var | **Dürüst atlama** — operatör görmeli |
| Davet/contact hiç mail modülü bağlamaz | Kullanıcı «gönderildi» sanır | **Sessiz ürün boşluğu P0** (altyapı skip değil, özellik yok) |
| `notifyEmployer*` return yok sayılır + catch boş | Unconfigured = sessiz işveren | **P1** |
| `emitCitizenNotice` fire-and-forget `.catch` log | Mail fail nakit yolunu kırmaz | Bilinçli; marketplace kariyer olayları bu sink’e **hiç bağlı değil** |

---

## 4. V2 Halka 3 — Önceliklendirilmiş muhkemleştirme matrisi

### P0 — döngüyü kıran / gelir-güven

| ID | Zayıf halka | Kanıt (özet) | Etki |
|---|---|---|---|
| **H3-P0-1** | Adaya davet/mesaj e-postası yok | `contact/route.ts`; `inviteKurumsalApplicant`; panel yalnız `/career` | Davetler okunmadan çürür; işveren «aday ilgilenmiyor» sanır |
| **H3-P0-2** | Kabul/ret işveren kokpitine/mailine yansımaz | Board yalnız `invited` bool; status yok | Çift taraflı ağ tek yön; operasyon kör |
| **H3-P0-3** | Kokpitte vitrin adayı bulma/eşleştirme yok | `loadOwnerKurumsalBoard` yalnız applications | «Yayınlı YetkinCV → kurumsal davet» vaadi ürün olarak kopuk; iki boru birleşmez |

### P1 — sık yol sürtünmesi

| ID | Zayıf halka | Kanıt (özet) | Etki |
|---|---|---|---|
| **H3-P1-1** | Vitrin contact sonrası aday e-postası asla paylaşılmaz | Interview yanıtı talent email basmaz; ACCEPTED sonrası employer notify yok | El sıkışma platform dışında; dönüşüm soğuk |
| **H3-P1-2** | `contactOptIn` yalnız kamu contact’ta | Davet API rızayı atlar | Politika tutarsızlığı / KVKK iletişimi |
| **H3-P1-3** | Yeni başvuru maili unconfigured/hata yutma | `notifyEmployerNewApplication` + boş catch | İşveren kokpiti yenilemeden habersiz |
| **H3-P1-4** | Genel ödeme onayı e-postası yok | `emitTransactionNotice` log-only | Claim/akademi dışındaki satın almalarda «makbuz gelmedi» |
| **H3-P1-5** | Shortlist/band değişiminde adaya mail yok | `application-status.ts` yalnız sayfa | Aday durumu kaçırır (davet P0 ailesinin hafif hali) |

### P2 — soğuk başlangıç / dil / parlatma

| ID | Zayıf halka | Kanıt (özet) | Etki |
|---|---|---|---|
| **H3-P2-1** | k&lt;5 boş durum «hiç profil yok» dili | `TALENT_DIRECTORY_EMPTY_MESSAGE` | Filtre eşiği ile gerçek boşluk ayrılmaz |
| **H3-P2-2** | İl alanı boş yayınlı profiller dizin filtresinde kaybolur | `city` CareerCv | Soğuk başlangıç uzar |
| **H3-P2-3** | PENDING iken işveren e-postası adaya açık | `toView` + panel L76 | «Rıza sonrası» yorumu ile kod uyumsuz (yorum: `interview-invite.ts` L1–3) |
| **H3-P2-4** | Serbest vs ilan puanı ayrımı UI’da var ama «otomatik shortlist» beklentisi riski | Cockpit L738–739 | Destek sorusu üretir (metin mevcut; eğitim/onboarding) |

---

## 5. Tedavi yönü (uygulanmadı — yalnız tespit)

Sıra önerisi (Halka 3 muhkemleştirme için):

1. **P0-1:** `CareerContactRequest` create sonrası adaya transactional mail (auth HTML kanalı veya notice SMTP) — davet + contact; deep link `/career`.
2. **P0-2:** Owner board’a invite `status` / `respondedAt` bağla; ACCEPTED/DECLINED kokpit + isteğe bağlı işveren maili.
3. **P0-3:** Ürün kararı: (a) kokpite vitrin arama + «ilanına davet et» köprüsü, veya (b) pazarlama metnini «yalnız başvuru kısa listesi» diye dürüstleştir.
4. **P1:** contactOptIn tek kapı; vitrin ACCEPTED’te kontrollü iletişim paylaşımı veya açık «e-posta platformdan geçmez, sen yaz» copy; `notifyEmployer*` status log + UI soft-fail; ödeme makbuzu kapsamını netleştir.
5. **P2:** k-eşik boş durum metni; şehir zorunluluğu / dizin notu; PENDING e-posta görünürlük politikası.

---

## 6. Denetim özeti (tek bakış)

| Soru | Kısa cevap |
|---|---|
| Yayınlı aday → kokpit eşleştirme? | **Yok** — yalnız başvuru listesi + serbest skor notu |
| Davet/mesaj → aday e-postası? | **Yok** — yalnız `/career` |
| Kabul/ret → işveren görünürlüğü? | **Yok** — yalnız «çağrıldı» |
| k=5 altı vitrin? | Boş kart; kişisel `/vize` açık; ilan borusu etkilenmez |
| Başvuru puanı shortlist’e? | **Evet** (ilan sınavı ağırlıklı); serbest YetkinCV hayır |
| Mail omurgası? | Resend (auth) + NOTICE SMTP (claim/akademi/citizen); kariyer ağ olayları bağlı değil |

**Halka 3 çekirdek teşhisi:** Veri modeli (`CareerContactRequest` + kurumsal application/band) çift taraflı ağı **taşıyacak kadar** var; **bildirim ve geri-kanal UX’i eksik** olduğu için marketplace döngüsü fiilen tek yönlü kalıyor.
