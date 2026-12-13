"use client";

import { dispatchStorefrontInitiateCheckout } from "@/components/commerce/storefront-pixel-bootstrap";

/** WhatsApp sipariş linki — tıklamada InitiateCheckout sinyalini basar. */
export function StorefrontOrderLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      className="mt-4 inline-block underline"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => dispatchStorefrontInitiateCheckout()}
    >
      {children}
    </a>
  );
}
