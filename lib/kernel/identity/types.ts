export type IdentityProfile = {
  userId: string;
  email: string;
  displayName: string | null;
  locale: string;
  timeZone: string;
  createdAt: Date;
};

export const PROFILE_SURFACE_PATH = "/profil" as const;
export const WALLET_SURFACE_PATH = "/cuzdan" as const;
export const PROFILE_WRITE_PATH = "/api/profile" as const;
export const PROFILE_BILLING_PATH = "/api/profile/billing" as const;
/** Profil sayfasındaki Fatura künyesi bölüm çapası; `/profil#fatura-kunyesi`. */
export const PROFILE_BILLING_SECTION_ID = "fatura-kunyesi" as const;
export const PROFILE_BILLING_SURFACE_HREF =
  `${PROFILE_SURFACE_PATH}#${PROFILE_BILLING_SECTION_ID}` as const;
export const PROFILE_CLOSE_PATH = "/api/profile/close" as const;
export const WALLET_REFUND_PATH = "/api/wallet/refund" as const;
export const DISPLAY_NAME_MAX_LENGTH = 80;
