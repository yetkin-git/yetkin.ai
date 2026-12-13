import { stripTezgahDeliverySignature } from "@/lib/tezgah/delivery-signature";

const SHARE_CAP = 1_200;

export function proposalSharePayload(markdown: string): {
  subject: string;
  whatsappHref: string;
  mailtoHref: string;
} {
  const body = stripTezgahDeliverySignature(markdown).replace(/[ \t]+\n/g, "\n").trim();
  const heading = body.match(/^##?\s+(.+)$/m)?.[1]?.trim();
  const subject = heading && heading.length >= 2 ? heading.slice(0, 80) : "Ticari teklif";
  const preview = body.length > SHARE_CAP ? `${body.slice(0, SHARE_CAP).trim()}…` : body;
  return {
    subject,
    whatsappHref: `https://wa.me/?text=${encodeURIComponent(preview)}`,
    mailtoHref: `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(preview)}`,
  };
}
