/** Saf tip modülü — `checkout-start.ts` (server-only) import edilmeden paylaşılır. */
export type CheckoutAnalyticsItem = {
  itemId: string;
  audience: "guest" | "member";
  trial?: boolean;
};
