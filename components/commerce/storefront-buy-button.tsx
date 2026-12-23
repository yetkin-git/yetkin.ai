"use client";

import { useState } from "react";
import { PaytrCheckoutIframe } from "@/components/kernel/paytr-checkout-iframe";
import {
  dispatchStorefrontInitiateCheckout,
  dispatchStorefrontPurchase,
} from "@/components/commerce/storefront-pixel-bootstrap";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { withRailApiVersion } from "@/lib/ui/rail-client-fetch";
import { parseRailClientJson } from "@/lib/ui/parse-rail-json";

type CheckoutResult = {
  checkout: {
    provider: "PAYTR" | "IYZICO";
    orderId: string;
    totalMinor: number;
    iframeUrl: string | null;
    paymentPageUrl: string | null;
    token: string | null;
  };
};

type Line = { variantId: string; title: string; amountMinor: number };

export function StorefrontBuyButton({
  slug,
  line,
  couponCode,
}: {
  slug: string;
  line: Line;
  couponCode?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [iframeUrl, setIframeUrl] = useState<string | null>(null);
  const [paymentPageUrl, setPaymentPageUrl] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [email, setEmail] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [city, setCity] = useState("");
  const [identityNumber, setIdentityNumber] = useState("");

  async function startCheckout() {
    if (pending) {
      return;
    }
    dispatchStorefrontInitiateCheckout();
    setPending(true);
    setError("");
    setNotice("");
    setIframeUrl(null);
    setPaymentPageUrl(null);
    try {
      const response = await fetch(
        `/api/commerce/storefront/${encodeURIComponent(slug)}/checkout`,
        withRailApiVersion({
          method: "POST",
          headers: {
            "content-type": "application/json",
            "Idempotency-Key": crypto.randomUUID(),
          },
          body: JSON.stringify({
            lines: [{ variantId: line.variantId, qty: 1 }],
            code: couponCode?.trim() || undefined,
            customerName: customerName.trim(),
            customerPhone: customerPhone.trim(),
            email: email.trim(),
            shippingAddress: shippingAddress.trim(),
            city: city.trim(),
            identityNumber: identityNumber.trim(),
          }),
        }),
      );
      const parsed = parseRailClientJson<CheckoutResult>(await response.json().catch(() => null));
      if (!parsed.ok) {
        setError(parsed.error);
        setPending(false);
        return;
      }
      const checkout = parsed.data.checkout;
      if (checkout.iframeUrl) {
        setIframeUrl(checkout.iframeUrl);
      } else if (checkout.paymentPageUrl) {
        setPaymentPageUrl(checkout.paymentPageUrl);
        window.location.assign(checkout.paymentPageUrl);
      } else {
        setError("Ödeme formu açılamadı.");
      }
    } catch {
      setError("Bağlantı kurulamadı. Yeniden dene.");
    }
    setPending(false);
  }

  if (!open) {
    return (
      <Button
        type="button"
        className="mt-4"
        variant="secondary"
        onClick={() => {
          dispatchStorefrontInitiateCheckout();
          setOpen(true);
        }}
      >
        Satın al
      </Button>
    );
  }

  return (
    <div className="mt-4 grid gap-3 rounded-[var(--radius-card)] border border-[var(--border)] p-3" data-storefront-buy="">
      <p className="text-sm font-medium">{line.title} — kart ile öde</p>
      <div>
        <Label htmlFor={`buy-name-${line.variantId}`}>Ad soyad</Label>
        <Input
          id={`buy-name-${line.variantId}`}
          value={customerName}
          maxLength={120}
          onChange={(event) => setCustomerName(event.target.value)}
        />
      </div>
      <div>
        <Label htmlFor={`buy-phone-${line.variantId}`}>Cep telefonu</Label>
        <Input
          id={`buy-phone-${line.variantId}`}
          value={customerPhone}
          maxLength={20}
          onChange={(event) => setCustomerPhone(event.target.value)}
        />
      </div>
      <div>
        <Label htmlFor={`buy-email-${line.variantId}`}>E-posta</Label>
        <Input
          id={`buy-email-${line.variantId}`}
          type="email"
          value={email}
          maxLength={160}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>
      <div>
        <Label htmlFor={`buy-address-${line.variantId}`}>Teslimat adresi</Label>
        <Input
          id={`buy-address-${line.variantId}`}
          value={shippingAddress}
          maxLength={500}
          onChange={(event) => setShippingAddress(event.target.value)}
        />
      </div>
      <div>
        <Label htmlFor={`buy-city-${line.variantId}`}>Şehir</Label>
        <Input
          id={`buy-city-${line.variantId}`}
          value={city}
          maxLength={80}
          onChange={(event) => setCity(event.target.value)}
        />
      </div>
      <div>
        <Label htmlFor={`buy-identity-${line.variantId}`}>Kimlik no (TCKN/VKN)</Label>
        <Input
          id={`buy-identity-${line.variantId}`}
          value={identityNumber}
          maxLength={20}
          inputMode="numeric"
          onChange={(event) => setIdentityNumber(event.target.value)}
        />
        <p className="mt-1 text-xs text-[var(--muted)]">iyzico ile ödemede zorunlu; 10-11 haneli.</p>
      </div>
      {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
      {notice ? <p className="text-sm text-[var(--emerald)]">{notice}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={pending} onClick={() => void startCheckout()}>
          {pending ? "Hazırlanıyor…" : "Ödemeye geç"}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>
          Vazgeç
        </Button>
      </div>
      {iframeUrl ? (
        <div className="mt-2">
          <PaytrCheckoutIframe
            src={iframeUrl}
            title="Kart ile ödeme"
            onReturn={(event) => {
              // P0-2: dönüşte iFrame kapanır; sonuç dürüst metinle basılır.
              setIframeUrl(null);
              if (event.ok) {
                dispatchStorefrontPurchase({
                  transactionId: event.merchantOid ?? undefined,
                  valueMinor: line.amountMinor,
                });
                setNotice("Ödeme penceresi kapandı. Siparişin onaylandığında mağazadan haber alırsın.");
                return;
              }
              setError("Ödeme tamamlanamadı veya iptal edildi. Yeniden deneyebilirsin.");
            }}
          />
        </div>
      ) : null}
      {paymentPageUrl ? (
        <p className="text-sm text-[var(--muted)]">Ödeme sayfasına yönlendiriliyorsun…</p>
      ) : null}
    </div>
  );
}
