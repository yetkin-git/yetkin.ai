/**
 * Yüzey kipi — `/tezgah` (ve misafir `/career`) iki kabukta açılabilir.
 *
 * - `vitrin`: dış vitrin üst menüsü (`PublicTopBar`). Misafir her zaman burada kalır;
 *   oturumlu kullanıcı da dış menüden Tezgâh'a geldiyse sol Sidebar'a atılmaz.
 * - `panel`: koyu sol Sidebar'lı iç platform kabuğu (`ShellChrome`). Yalnız oturumlu
 *   çalışma modunda — "Çalışma alanına geç" (`/dashboard`) veya sidebar modül rotaları.
 *
 * Oturumlu `/career` bu çereze bakmaz; sayfa doğrudan `AppShell` basar.
 *
 * Kip bir arayüz tercihidir (güvenlik kararı değil): yetki her zaman sunucuda
 * `getSession` / `requirePageSession` ile verilir. Çerez yalnız kabuk seçer.
 */
export const SURFACE_MODE_COOKIE = "yetkin_yuzey";

export const SURFACE_MODES = ["vitrin", "panel"] as const;
export type SurfaceMode = (typeof SURFACE_MODES)[number];

/** Oturumlu kullanıcı için çerez yoksa çalışma kipi (panel) varsayılır. */
export function resolveSurfaceMode(raw: string | null | undefined, signedIn: boolean): SurfaceMode {
  if (!signedIn) {
    return "vitrin";
  }
  return raw === "vitrin" ? "vitrin" : "panel";
}
