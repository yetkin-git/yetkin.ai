# Ops — Destek Masası

İndeks: `.system_docs/OPS_RUNBOOK.md`. Kod evi: `lib/kernel/support/*`, `/admin/support`, `/api/support/contact`, `/api/webhooks/resend/inbound`.

Destek masası **web formu + Resend Inbound e-posta** kabul eder. L1 otonom yanıt varsayılan **kapalıdır**. Kapalıyken veya güven düşükken taslak `/admin/support` kuyruğuna düşer; kendiliğinden gitmez.

## Ortam

| Env | Anlam | Varsayılan |
|-----|--------|------------|
| `SUPPORT_INBOUND_WEBHOOK_SECRET` | Resend inbound Standard-Webhooks sırı (`whsec_…`). `AUTH_EMAIL_HOOK_SECRET` ile **paylaşılmaz**. | boş → imza fail-closed |
| `SUPPORT_MAIL_FROM` | Giden yanıt From | `Yetkin Destek <destek@yetkin.ai>` |
| `SUPPORT_AUTO_REPLY_ENABLED` | `1`/`true` değilse L1 otomatik gönderim yok | `false` |
| `SUPPORT_DAILY_AUTO_REPLY_LIMIT` | TRT günü L1 tavanı | `40` |
| `SUPPORT_AUTO_REPLY_CONFIDENCE` | L1 güven eşiği 0–100 | `80` |
| `SUPPORT_NOTIFY_EMAIL` | L2 taslak uyarısı (opsiyonel) | boş → uyarı yok |
| `AUTH_RESEND_API_KEY` | Received Emails API + giden HTTP | mevcut auth anahtarı |

Gövde çekimi: `GET https://api.resend.com/emails/receiving/{email_id}`. SDK yok.

## Resend Inbound

1. Apex MX’e **dokunma**. Inbound hedefi Resend’in verdiği alt alan / MX kaydıdır.
2. Dashboard → Webhooks → `email.received` → `https://yetkin.ai/api/webhooks/resend/inbound`.
3. Sır `SUPPORT_INBOUND_WEBHOOK_SECRET` (`whsec_…`). İmza: mevcut `verifyEmailHookSignature` (Svix / Standard-Webhooks).
4. Webhook ACK hızlıdır. LLM **route içinde çağrılmaz**; `support/reply-requested` Inngest olayına (veya Inngest yoksa arka plan adımına) düşer.

## Döngü ve sistem bildirimi

`triage.ts` beş katman: sistem gönderen, LinkedIn/Vercel/GitHub/Resend alan adı, RFC 3834 başlıkları, `X-Loop: destek@yetkin.ai`, 60 sn cooldown. Eşleşen kayıt `IGNORED`; AI maliyeti sıfır.

## L1 / L2 karar

| Koşul | Sonuç |
|-------|--------|
| Şalter açık + ilk temas + güven ≥ eşik + hassas/insan yok + günlük tavan | L1 `AI_SENT` + AI disclaimer |
| followup / insan talebi / KVKK-iade / düşük güven / şalter kapalı | L2 `DRAFT_READY` → `/admin/support` |
| Sistem / döngü | `IGNORED` |

Giden başlıklar: `Auto-Submitted: auto-replied`, `X-Loop: destek@yetkin.ai`, `Reply-To: destek@yetkin.ai`, `In-Reply-To` / `References`.

## Operatör kontrol listesi

1. `.env` SUPPORT_* satırları dolu mu? Şalter bilinçli mi?
2. Resend webhook imza yeşil mi? (`support.inbound.signature_rejected` logu yok)
3. `/admin/support` kuyruğu okunuyor mu?
4. L1 açmadan önce bir hafta yalnız taslak izle; sonra düşük tavanla aç.
5. Günlük tavan dolunca yeni L1 yok; taslak masaya düşer.
