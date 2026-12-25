/**
 * Supabase Auth yön sicili — Dashboard Redirect URLs ile birebir.
 * PKCE `?code=` `/auth/callback` üzerinden; açık yön (open redirect) yok.
 */

import { sanitizeBridgeSearch } from "@/lib/kernel/contextual-bridge-params";
import { PASSWORD_RECOVERY_PATH } from "@/lib/kernel/auth/password";
import { ADMIN_CATALOG_LOGIN_NEXT, CITIZEN_LOGIN_PATH } from "@/lib/kernel/security/edge-guard";
import { TEZGAH_NEXT_TOOL_IDS } from "@/lib/kernel/auth/tezgah-tool-next";

export const AUTH_CALLBACK_PATH = "/auth/callback";
export const AUTH_CALLBACK_ERROR_PATH = "/login";

/**
 * Oturum açma / genel dönüş varsayılanı. `/dashboard` allowlist'te kalır.
 * Mevcut kullanıcı için kokpit doğru hedeftir — bu değer **kayıt** akışı için değil,
 * giriş ve sığınak dönüşleri için geçerlidir.
 */
export const AUTH_CALLBACK_DEFAULT_NEXT = "/dashboard";

/**
 * B-03 — yeni kullanıcının ilk değer anı.
 *
 * Önce kayıt sonrası kullanıcı `/dashboard`'a düşüyordu: dört boş kartlı kokpit.
 * Ürünün en güçlü anı (Tezgâh'ta 30 saniyede belge üretmek) tam burada kayboluyordu.
 *
 * Yeni hesap artık doğrudan Tezgâh'a iner. `AUTH_CALLBACK_DEFAULT_NEXT`'ten ayrı
 * durur: giriş yapan mevcut kullanıcı kokpite döner, **yeni** kullanıcı üretime girer.
 *
 * Neden sorgu dizesi burada yok: `next` ayrıştırıcısı (doğru biçimde) sorguyu
 * düşürür — açık yön savunması query'yi taşımaz. `/tezgah` varsayılan olarak
 * Web Site Analizi'ni açar (`TEZGAH_DESK_DEFAULT = "tetkik"`); ana sayfa birincil
 * CTA ile aynı vaat. `ilk=1` işareti doğrulama dönüşünde eklenir
 * (`markSignupFirstValueLanding`).
 */
export const AUTH_SIGNUP_FIRST_VALUE_NEXT = "/tezgah" as const;

/**
 * Kayıt doğrulaması dönüşünde `?tool=tetkik&ilk=1` işaretini ekler.
 *
 * Yalnız iki koşul birlikteyse: `type=signup` (e-posta doğrulaması) **ve** hedef
 * varsayılan Tezgâh yoludur. Kullanıcı özel bir `next` verdiyse ona dokunulmaz;
 * açık yön allowlist'i değişmez.
 */
export function markSignupFirstValueLanding(input: {
  next: string;
  type?: string | null;
}): string {
  if (input.type?.trim() !== "signup") {
    return input.next;
  }
  if (input.next !== AUTH_SIGNUP_FIRST_VALUE_NEXT) {
    return input.next;
  }
  return `${AUTH_SIGNUP_FIRST_VALUE_NEXT}?tool=tetkik&${SIGNUP_FIRST_VALUE_PARAM}=1`;
}

/** Kayıt sonrası "ilk değer" işareti. Sorgu parametresi adı — tek yerde. */
export const SIGNUP_FIRST_VALUE_PARAM = "ilk" as const;
/** POST — çerezleri siler, 303 ile girişe döner. Kenar kind: public. */
export const AUTH_LOGOUT_API_PATH = "/api/auth/logout";
/** POST — vatandaş kaydı. Kenar kind: public. Doğrulama zorunlu değilse oturum çerezi yazar. */
export const AUTH_REGISTER_API_PATH = "/api/auth/register";
/** POST — şifre sıfırlama e-postası. Kenar kind: public. SMTP 500 Türkçe basılır. */
export const AUTH_RESET_PASSWORD_API_PATH = "/api/auth/reset-password";
/** POST — doğrulama postasını yeniden gönderir. Kenar kind: public. */
export const AUTH_RESEND_CONFIRMATION_API_PATH = "/api/auth/resend-confirmation";

/** Dashboard allowlist — path (query `next` aynı origin'de kalır). */
export const SUPABASE_DASHBOARD_REDIRECT_PATHS = [
  AUTH_CALLBACK_PATH,
  PASSWORD_RECOVERY_PATH,
] as const;

const NEXT_EXACT = new Set([
  AUTH_CALLBACK_DEFAULT_NEXT,
  PASSWORD_RECOVERY_PATH,
  CITIZEN_LOGIN_PATH,
  "/register",
  "/kurumsal",
  "/kurumsal/ilanlar",
  "/fiyatlandirma",
]);
/** Vatandaş odaları + sığınaklar. `/admin` kökü dönüş değildir. Satış kataloğu ayrı durur. Donmuş oda next değil. Junior ders listesi dönüş yoludur. */
const NEXT_PREFIXES = [
  "/dashboard",
  "/cuzdan",
  "/profil",
  "/pasaport",
  "/academy",
  "/career",
  "/freelancer",
  "/junior",
  "/tezgah",
  "/magazam",
  "/e-ticaret",
  "/panel/e-ticaret",
  "/panel/hibe",
  "/hibe",
  "/ilan",
  "/vize",
  "/kasa",
  "/fiyatlandirma",
  /** Misafir Pro sahiplenme — giriş sonrası `/claim/{token}` köprüsü. */
  "/claim",
] as const;

/**
 * K3 — satın alma / kasa niyeti.
 * `next` ödeme veya paket yüzeyi ise kayıt sonrası e-posta doğrulama
 * beklerken kullanıcıya yumuşak geçiş (ücretsiz Tezgâh + doğrulama sonrası dönüş) sunulur.
 * E-posta doğrulamasını baypas etmez; ödeme API'leri oturum ister.
 */
export function isPurchaseIntentNext(raw: string | null | undefined): boolean {
  const parsed = parseSafeAuthNext(raw);
  if (!parsed) {
    return false;
  }
  const path = parsed.pathname;
  if (path === "/fiyatlandirma" || path === "/kasa" || path === "/cuzdan") {
    return true;
  }
  if (path.startsWith("/kasa/") || path.startsWith("/cuzdan/")) {
    return true;
  }
  if (path === "/e-ticaret" || path.startsWith("/panel/e-ticaret")) {
    return true;
  }
  if (path === "/junior/checkout" || path.startsWith("/junior/checkout/")) {
    return true;
  }
  return false;
}

function stripTrailingSlash(origin: string): string {
  return origin.replace(/\/+$/, "");
}

function sanitizeNextPathname(raw: string | null | undefined): string | null {
  return parseSafeAuthNext(raw)?.pathname ?? null;
}

/**
 * Allowlist path + isteğe bağlı güvenli çapa (`#satin-al`) + isteğe bağlı
 * **sanitize edilmiş köprü sorgusu** (`?kaynak=…&pozisyon=…`) + kampanya
 * etiketleri (`utm_*`) + e-ticaret paket seçimi (`plan`).
 *
 * Neden sorgu tamamen düşürülmüyor: `/kurumsal/ilanlar?pozisyon=…` gibi bir
 * köprü hedefine oturumsuz gelen kullanıcı giriş yaptığında ön-doldurma
 * kayboluyordu. Açık yön savunması **serbest sorguyu** taşımamalıdır.
 * Köprü anahtarları sanitizer'dan geçer. `utm_source`, `utm_medium`,
 * `utm_campaign`, `utm_term` ve `utm_content` dar bir kampanya alfabesiyle
 * korunur; kayıt duvarı kampanya kaynağını koparmaz. `plan` yalnız
 * `starter|growth|scale` ise kalır. Tezgâh derin bağlantısı `tool` yalnız
 * `TEZGAH_NEXT_TOOL_IDS` (katalogdaki `TEZGAH_TOOL_IDS` ile aynı dizi)
 * allowlist'indeyse kalır. `redirect`, `next` ve diğer anahtarlar düşer.
 */
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const;
const TEZGAH_TOOL_QUERY = new Set<string>(TEZGAH_NEXT_TOOL_IDS);
const UTM_VALUE = /^[A-Za-z0-9][A-Za-z0-9._~+\-]{0,79}$/;
const COMMERCE_PLAN_QUERY = /^(starter|growth|scale)$/;
/**
 * Misafir dönüşünde taşınan sekme. Hibe sekmeleri ve e-ticaret havuz sekmeleri.
 * Tanınmayan değer düşer.
 */
const SAFE_NEXT_SEKME = new Set([
  "analiz",
  "programlar",
  "proje",
  "arsiv",
  "basvuru",
  "ajans",
  "havuz",
  "kanallar",
  "siparis",
  "buyume",
]);
const FIKIR_MAX_LEN = 400;
const HIBE_NEXT_BUSINESS_KINDS = new Set(["esnaf", "kobi", "startup", "danismanlik"]);
const HIBE_NEXT_NACE_GROUPS = new Set([
  "01",
  "10",
  "13",
  "22",
  "25",
  "28",
  "41",
  "46",
  "47",
  "49",
  "55",
  "56",
  "62",
  "70",
  "72",
  "86",
]);
const HIBE_NEXT_GRANT_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{1,119}$/;

function sanitizeUtmValue(raw: string | null): string | null {
  const value = raw?.trim() ?? "";
  if (!value || value.length > 80 || !UTM_VALUE.test(value)) {
    return null;
  }
  return value;
}

/** Kampanya etiketleri ve paket seçimi. Zararlı veya serbest değer düşer. */
function sanitizeCampaignSearch(rawQuery: string): string {
  const params = new URLSearchParams(rawQuery);
  const out = new URLSearchParams();
  for (const key of UTM_KEYS) {
    const value = sanitizeUtmValue(params.get(key));
    if (value) {
      out.set(key, value);
    }
  }
  const plan = params.get("plan")?.trim().toLowerCase() ?? "";
  if (COMMERCE_PLAN_QUERY.test(plan)) {
    out.set("plan", plan);
  }
  return out.toString();
}

function sanitizeFikirValue(raw: string | null): string | null {
  const value = raw?.replace(/\s+/g, " ").trim() ?? "";
  if (!value) {
    return null;
  }
  const limited = value.length > FIKIR_MAX_LEN ? value.slice(0, FIKIR_MAX_LEN).trim() : value;
  if (!limited || /[\u0000-\u001F\u007F<>`]/.test(limited) || /javascript\s*:|data\s*:/i.test(limited)) {
    return null;
  }
  return limited;
}

function sanitizeIntegerQueryValue(raw: string | null, max: number): string | null {
  const value = raw?.trim() ?? "";
  if (!/^\d{1,6}$/.test(value)) {
    return null;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > max) {
    return null;
  }
  return String(parsed);
}

function sanitizeHibeProvinceQueryValue(raw: string | null): string | null {
  const value = raw?.trim() ?? "";
  if (!/^\d{2}$/.test(value)) {
    return null;
  }
  const parsed = Number(value);
  return parsed >= 1 && parsed <= 81 ? value : null;
}

/** `fikir` uzunluk sınırlı düz metin; `sekme`/`mod` ve hibe firmografisi yalnız allowlist. */
function sanitizeGuestContextSearch(rawQuery: string): string {
  const params = new URLSearchParams(rawQuery);
  const out = new URLSearchParams();
  const sekme = params.get("sekme")?.trim().toLowerCase() ?? "";
  if (SAFE_NEXT_SEKME.has(sekme)) {
    out.set("sekme", sekme);
  }
  // Vitrin CTA `/panel/hibe?mod=agency` — giriş/kayıt köprüsünde ajans masası korunur.
  const mod = params.get("mod")?.trim().toLowerCase() ?? "";
  if (mod === "agency") {
    out.set("mod", "agency");
  }
  const fikir = sanitizeFikirValue(params.get("fikir"));
  if (fikir) {
    out.set("fikir", fikir);
  }
  const il = sanitizeHibeProvinceQueryValue(params.get("il"));
  if (il) {
    out.set("il", il);
  }
  const nace = params.get("nace")?.trim() ?? "";
  if (HIBE_NEXT_NACE_GROUPS.has(nace)) {
    out.set("nace", nace);
  }
  const isletme = params.get("isletme")?.trim().toLowerCase() ?? "";
  if (HIBE_NEXT_BUSINESS_KINDS.has(isletme)) {
    out.set("isletme", isletme);
  }
  const calisan = sanitizeIntegerQueryValue(params.get("calisan"), 100_000);
  if (calisan) {
    out.set("calisan", calisan);
  }
  const yas = sanitizeIntegerQueryValue(params.get("yas"), 150);
  if (yas) {
    out.set("yas", yas);
  }
  const grantId = params.get("grantId")?.trim() ?? "";
  if (HIBE_NEXT_GRANT_ID.test(grantId)) {
    out.set("grantId", grantId);
  }
  if (params.get("hesap")?.trim() === "1") {
    out.set("hesap", "1");
  }
  return out.toString();
}

/** `?tool=` yalnız tezgâh araç kimliğiyse korunur. Başka değer düşer. */
function sanitizeTezgahToolSearch(rawQuery: string): string {
  const tool = new URLSearchParams(rawQuery).get("tool")?.trim() ?? "";
  if (!TEZGAH_TOOL_QUERY.has(tool)) {
    return "";
  }
  return new URLSearchParams({ tool }).toString();
}

/**
 * Kayıt ilk-değer bayrağı. Yalnız `ilk=1` kabul edilir; serbest değer düşer.
 * OAuth / register href `next` içinde taşınabilir; açık yön yüzeyi değildir.
 */
function sanitizeSignupFirstValueSearch(rawQuery: string): string {
  const value = new URLSearchParams(rawQuery).get(SIGNUP_FIRST_VALUE_PARAM)?.trim() ?? "";
  if (value !== "1") {
    return "";
  }
  return new URLSearchParams({ [SIGNUP_FIRST_VALUE_PARAM]: "1" }).toString();
}

function mergeSearch(bridge: string, campaign: string): string {
  const out = new URLSearchParams(bridge);
  const extra = new URLSearchParams(campaign);
  for (const [key, value] of extra) {
    out.set(key, value);
  }
  return out.toString();
}
const SAFE_NEXT_HASH = /^[a-z][a-z0-9-]{0,47}$/;

function parseSafeAuthNext(
  raw: string | null | undefined,
): { pathname: string; hash: string; query: string } | null {
  const path = raw?.trim() ?? "";
  /**
   * Açık yön kontrolleri **yalnız yol** üzerinde koşar. Sorgu zaten allowlist +
   * sanitizer'dan geçiyor (`sanitizeBridgeSearch` yalnız üç anahtar döndürür),
   * yani `?utm_source=https://…` gibi bir değer kaçış yüzeyi değildir. Kontrolü
   * tüm dizeye uygulamak geçerli bir köprü ön-doldurmasını da düşürüyordu
   * (`/kurumsal/ilanlar?pozisyon=…&utm=…` → `/login`).
   */
  /**
   * Sıra önemlidir: önce **çapa**, sonra **sorgu**. Ters sırada
   * `/tezgah?kaynak=hibe#tetkik` adresinde çapa sorgunun içinde kalıyor ve
   * hem çapa hem ön-doldurma düşüyordu.
   */
  const hashIndex = path.indexOf("#");
  const withoutHash = hashIndex >= 0 ? path.slice(0, hashIndex) : path;
  const hashRaw = hashIndex >= 0 ? path.slice(hashIndex + 1) : "";
  const queryIndex = withoutHash.indexOf("?");
  const pathname = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash;
  const rawQuery = queryIndex >= 0 ? withoutHash.slice(queryIndex + 1) : "";
  if (!pathname.startsWith("/") || pathname.startsWith("//") || pathname.includes("\\")) {
    return null;
  }
  if (!pathname || pathname.includes("..")) {
    return null;
  }
  /**
   * Şema kontrolü **yalnız yol üzerinde**. Çapa (`#javascript:…`) kendi
   * allowlist'ine (`SAFE_NEXT_HASH`) takılır ve düşer; ama yol geçerliyse
   * hedef korunur. Kontrolü tüm dizeye uygulamak `#javascript:alert(1)` taşıyan
   * bir `/academy/...` hedefini tümden `/login`'e düşürüyordu (regresyon).
   */
  if (pathname.includes(":")) {
    // `https://…`, `javascript:…` ve `/%2F%2F` çözümü sonrası şemalar buraya düşer.
    return null;
  }
  const hash = hashRaw && SAFE_NEXT_HASH.test(hashRaw) ? `#${hashRaw}` : "";
  // Köprü anahtarları, kampanya etiketleri, tezgâh `tool` ve kayıt `ilk` bayrağı korunur.
  const query = rawQuery
    ? mergeSearch(
        mergeSearch(
          mergeSearch(
            mergeSearch(sanitizeBridgeSearch(rawQuery), sanitizeCampaignSearch(rawQuery)),
            sanitizeTezgahToolSearch(rawQuery),
          ),
          sanitizeGuestContextSearch(rawQuery),
        ),
        sanitizeSignupFirstValueSearch(rawQuery),
      )
    : "";
  return { pathname, hash, query };
}

/** `pathname` + sanitize edilmiş köprü sorgusu + güvenli çapa. */
function composeNextPath(parsed: { pathname: string; hash: string; query: string }): string {
  return `${parsed.pathname}${parsed.query ? `?${parsed.query}` : ""}${parsed.hash}`;
}

export function isSafeAuthNextPath(raw: string | null | undefined): boolean {
  const pathname = sanitizeNextPathname(raw);
  if (!pathname) {
    return false;
  }
  if (NEXT_EXACT.has(pathname) || pathname === ADMIN_CATALOG_LOGIN_NEXT) {
    return true;
  }
  return NEXT_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function buildCitizenLoginHref(nextPath?: string | null): string {
  const parsed = parseSafeAuthNext(nextPath);
  if (!parsed || !isSafeAuthNextPath(parsed.pathname)) {
    return CITIZEN_LOGIN_PATH;
  }
  return `${CITIZEN_LOGIN_PATH}?next=${encodeURIComponent(composeNextPath(parsed))}`;
}

/** Kayıt formu `next` okur. Allowlist giriş ile aynıdır. */
export function buildCitizenRegisterHref(nextPath?: string | null): string {
  const parsed = parseSafeAuthNext(nextPath);
  if (!parsed || !isSafeAuthNextPath(parsed.pathname)) {
    return "/register";
  }
  return `/register?next=${encodeURIComponent(composeNextPath(parsed))}`;
}

export function resolvePostLoginPath(rawNext?: string | null): string {
  const parsed = parseSafeAuthNext(rawNext);
  if (
    parsed &&
    isSafeAuthNextPath(parsed.pathname) &&
    parsed.pathname !== CITIZEN_LOGIN_PATH &&
    parsed.pathname !== "/register"
  ) {
    return composeNextPath(parsed);
  }
  return AUTH_CALLBACK_DEFAULT_NEXT;
}

/** `/login?next=...` — query decode + allowlist; açık yön dashboard'a düşer. */
export function readPostLoginPathFromSearch(
  search: string | URLSearchParams | null | undefined,
  nextHint?: string | null,
): string {
  const params =
    search instanceof URLSearchParams
      ? search
      : new URLSearchParams(typeof search === "string" ? search.replace(/^\?/, "") : "");
  return resolvePostLoginPath(params.get("next") ?? nextHint);
}

export function resolveAuthCallbackNext(input: {
  next?: string | null;
  type?: string | null;
}): string {
  if (input.type?.trim() === "recovery") {
    return PASSWORD_RECOVERY_PATH;
  }
  const parsed = parseSafeAuthNext(input.next);
  if (parsed && isSafeAuthNextPath(parsed.pathname)) {
    // B-03: hedef açıkça `/dashboard` (yani "varsayılan") ve dönüş türü kayıt
    // doğrulamasıysa kullanıcıyı boş kokpite değil ilk üretim ekranına indir.
    if (
      input.type?.trim() === "signup" &&
      parsed.pathname === AUTH_CALLBACK_DEFAULT_NEXT &&
      !parsed.hash &&
      !parsed.query
    ) {
      return markSignupFirstValueLanding({
        next: AUTH_SIGNUP_FIRST_VALUE_NEXT,
        type: input.type,
      });
    }
    return composeNextPath(parsed);
  }
  if (input.type?.trim() === "signup") {
    return markSignupFirstValueLanding({
      next: AUTH_SIGNUP_FIRST_VALUE_NEXT,
      type: input.type,
    });
  }
  return AUTH_CALLBACK_DEFAULT_NEXT;
}

export function buildAuthCallbackRedirectTo(origin: string, next?: string): string {
  const base = stripTrailingSlash(origin);
  const url = new URL(AUTH_CALLBACK_PATH, `${base}/`);
  if (next && isSafeAuthNextPath(next)) {
    const parsed = parseSafeAuthNext(next);
    if (parsed) {
      url.searchParams.set("next", composeNextPath(parsed));
    }
  }
  return url.toString();
}

/**
 * E-posta doğrulama `emailRedirectTo`.
 *
 * Opsiyonel `next` yalnız allowlist / `resolvePostLoginPath` ile doğrulanmışsa
 * mail linkine yazılır. Yoksa veya güvensizse varsayılan (`/dashboard`) kalır;
 * callback `type=signup` iken bunu Tezgâh ilk-değer ekranına çevirir.
 * Özel niyet (`/fiyatlandirma`, `/career#yetkincv`, …) doğrulama sonrası korunur.
 */
export function buildSignupEmailRedirectTo(origin: string, next?: string | null): string {
  return buildAuthCallbackRedirectTo(origin, resolvePostLoginPath(next));
}

export function buildPasswordResetRedirectTo(origin: string): string {
  return buildAuthCallbackRedirectTo(origin, PASSWORD_RECOVERY_PATH);
}

export function supabaseDashboardRedirectUrls(appUrl: string): string[] {
  const origin = stripTrailingSlash(appUrl);
  return SUPABASE_DASHBOARD_REDIRECT_PATHS.map((path) => `${origin}${path}`);
}

export function resolveAuthOrigin(requestUrl: URL, env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    return stripTrailingSlash(configured);
  }
  return requestUrl.origin;
}
