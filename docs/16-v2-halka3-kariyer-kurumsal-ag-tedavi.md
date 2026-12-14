# 16. V2 Halka 3 — YetkinCV ↔ Kurumsal Çift Taraflı Ağ & Bildirim Döngüsü — Tedavi Raporu

**Proje:** yetkin.ai  
**Aşama:** Tedavi (uygulandı) — **İkinci Dövme / V2 Muhkemleştirme · Halka 3**  
**Tarih:** 2026-12-14  
**Önceki belge:** `docs/16-v2-halka3-kariyer-kurumsal-ag-tespit.md`  
**Kapsam:** H3-P0-1, H3-P0-2, H3-P0-3, H3-P1-1, H3-P1-2, H3-P2-1.  
**Korunanlar:** `TALENT_DIRECTORY_K_MIN = 5`, KVKK rıza/silme, `verify:sen-axis` / `verify:copy-tone` / `verify:api-auth`.

---

## 1. Tedavi özeti

| ID | Zayıf halka | Tedavi | Sonuç |
|---|---|---|---|
| **H3-P0-1** | Davet/mesaj → adaya e-posta yok | `CareerContactRequest` create sonrası `notifyTalentNewInterviewMessage` (`sendAuthHtmlMail`, deep link `/career#davetler`) | Aday panele girmeden haberdar olur |
| **H3-P1-2** | `contactOptIn` yalnız kamu contact’ta | `inviteKurumsalApplicant` aynı `contactOptInAt` kapısı | Tek rıza politikası |
| **H3-P0-2** | Kabul/ret kokpite yansımaz | Board `inviteStatus` + `inviteRespondedAtLabel`; UI «Yanıt Bekliyor / Kabul Etti / Reddetti» | Geri kanal görünür |
| **H3-P1-1** | Vitrin ACCEPTED’te iletişim paylaşılmaz | ACCEPTED → işveren maili; `sealHash` doluysa aday e-postası mektupta | El sıkışma platform üzerinden |
| **H3-P0-3** | Kokpitte vitrin yolu yok | Üst şerit: «Yetenek Vitrininde Aday Ara» → `/career/vitrin` | İki boru köprülenir |
| **H3-P2-1** | Boş vitrin «hiç profil yok» dili | `TALENT_DIRECTORY_EMPTY_MESSAGE` eşik diline çekildi | Soğuk başlangıç dürüst |

---

## 2. Kod değişiklikleri

### 2.1 İşlem e-postası omurgası

- **Yeni:** `lib/career/interview-notify.ts`
  - `notifyTalentNewInterviewMessage` — adaya davet (`invite`) / kamu kartı mesajı (`contact`)
  - `notifyEmployerInterviewAccepted` — ACCEPTED sonrası işveren; vitrin için `includeTalentEmail`
  - Kanal: mevcut `sendAuthHtmlMail` (Resend → AUTH/NOTICE SMTP)
  - Davranış: unconfigured / hata → yapılandırılmış log; isteği bozmaz

### 2.2 Yazma yolları

- `app/api/career/contact/route.ts` — create sonrası adaya mail
- `inviteKurumsalApplicant` (`lib/sales/kurumsal-screening-load.ts`) — `contactOptInAt` zorunlu; create sonrası adaya mail
- `respondToInterviewInvite` (`lib/career/interview-invite.ts`) — `ACCEPTED` → işveren maili; vitrin (`sealHash`) → iletişim paylaşımı

### 2.3 İşveren kokpit geri kanalı

- `OwnerApplicantView`: `inviteStatus`, `inviteRespondedAtLabel`
- `loadOwnerKurumsalBoard`: invite `status` / `respondedAt` okunur
- `components/kurumsal/screening-cockpit.tsx`: düz «Görüşmeye çağrıldı» kaldırıldı; gerçek yanıt durumu + tarih

### 2.4 Vitrin köprüsü + boş durum dili

- Kokpit üst aksiyon şeridi: **Yetenek Vitrininde Aday Ara** → `TALENT_DIRECTORY_PATH` (`/career/vitrin`)
- `TALENT_DIRECTORY_EMPTY_MESSAGE`: «Bu uzmanlık ve şehir grubunda henüz 5 onaylı profil eşiği dolmadı; açık ilanları inceleyebilir veya diğer gruplara bakabilirsin»
- `app/career/page.tsx`: `id="davetler"` derin bağlantı hedefi

### 2.5 Test sözleşmeleri

- `tests/career/hibe-and-interview.test.ts` — `#davetler`, employer notify, vitrin email paylaşımı
- `tests/career/directory-and-privacy.test.ts` — contact → talent notify (JSON’da e-posta sızıntısı yok)
- `tests/sales/employer-verify-and-bands.test.ts` — kokpit durum + vitrin köprüsü + contactOptIn

---

## 3. Bilinçli korunumlar

1. `TALENT_DIRECTORY_K_MIN = 5` gevşetilmedi; `assertKMin` aynı.
2. Aday e-postası **JSON API yanıtına** basılmaz (contact + interview route sözleşmesi).
3. Vitrin iletişim paylaşımı yalnız **ACCEPTED** + `sealHash` (kamu kartı kaynağı) iken işveren mailine yazılır.
4. İlan yolunda aday e-postası zaten başvuru satırında; ACCEPTED maili iletişim satırını zorunlu kılmaz.
5. KVKK silme yolu (`cv-privacy`) ve `contactOptIn` rıza modeli dokunulmadı (yalnız davet kapısı hizalandı).
6. Mail unconfigured = dürüst atlama + log; nakit / create / yanıt yolu durmaz.

---

## 4. Test ve kapı mühürleri

Çalıştırılan kapılar (**hepsi exit 0**):

1. `npx tsc --noEmit` — OK  
2. `npm run verify:sen-axis` — OK (1052 dosya)  
3. `npm run verify:copy-tone` — OK (590 dosya, 0 hata)  
4. `npx vitest run tests/career/ tests/sales/ tests/ui/` — OK (65 dosya / 414 test)  


---

## 5. Bilinçli ertelenenler (tespit P1/P2, bu halkada yok)

- H3-P1-3: yeni başvuru maili return/log sıkılaştırma  
- H3-P1-4: genel ödeme onayı e-postası  
- H3-P1-5: shortlist/band değişiminde adaya mail  
- H3-P2-2: il alanı boş yayınlı profiller dizin filtresi  
- H3-P2-3: PENDING iken işveren e-postası görünürlük politikası  
- H3-P2-4: serbest vs ilan puanı onboarding metni  

---

## 6. Kapanış

Halka 3 çekirdeği onarıldı: davet/mesaj artık adaya ulaşır, kabul/ret işveren kokpitine ve mailine yansır, vitrin kabulünde rıza sonrası iletişim paylaşılır, kokpitten vitrin arama köprüsü açılır ve k=5 boş durum dili dürüstleştirildi. Marketplace döngüsü tek yönlü kayıt olmaktan çıkıp çift taraflı bildirim + görünürlük kazanır.
