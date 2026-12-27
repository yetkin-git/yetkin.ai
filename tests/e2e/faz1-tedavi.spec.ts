import { expect, test, type Locator, type Page } from "@playwright/test";

type NoJsFormCase = {
  path: string;
  fields: Record<string, string>;
};

async function scrollToDocumentEnd(page: Page) {
  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await page.waitForTimeout(50);
}

async function expectElementHit(locator: Locator) {
  const result = await locator.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(x, y);
    const dialog = hit?.closest('[role="dialog"]') ?? null;
    return {
      hitInside: hit === element || (hit instanceof Node && element.contains(hit)),
      hitTag: hit?.tagName ?? null,
      hitText: hit?.textContent?.replace(/\s+/g, " ").trim() ?? "",
      dialogLabel: dialog?.getAttribute("aria-label") ?? null,
      x,
      y,
      scrollY: window.scrollY,
    };
  });
  expect(result.hitInside, JSON.stringify(result)).toBe(true);
  expect(result.dialogLabel, JSON.stringify(result)).toBeNull();
  return result;
}

test.describe("Faz 1 P0-01 — çerez şeridi mobil kimlik CTA'larını kapatmaz", () => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 320, height: 568 },
  ] as const) {
    test(`register ve login kontrolleri ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/register?next=%2Fpanel%2Fe-ticaret");
      await expect(page.getByRole("dialog", { name: "Çerez tercihi" })).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollHeight - window.innerHeight,
      );
      expect(overflow).toBeGreaterThan(40);

      await scrollToDocumentEnd(page);
      const submit = page.getByRole("button", { name: "Hesap oluştur" });
      await expect(submit).toBeEnabled();
      await expectElementHit(submit);

      const login = page.getByRole("link", { name: "Giriş", exact: true });
      await expectElementHit(login);
      await login.click();
      await expect(page).toHaveURL(/\/login\?next=%2Fpanel%2Fe-ticaret$/);

      const register = page.getByRole("link", { name: "Kayıt", exact: true });
      await expect(register).toBeVisible();
      await scrollToDocumentEnd(page);
      await expectElementHit(register);
    });
  }
});

test.describe("Faz 1 P1-01 — JS kapalıyken hassas form URL'ye yazılmaz", () => {
  test.use({ javaScriptEnabled: false });

  for (const item of ([
    {
      path: "/login",
      fields: {
        email: "faz1-login@example.test",
        password: "Faz1LoginSecret9",
      },
    },
    {
      path: "/register",
      fields: {
        email: "faz1-register@example.test",
        password: "Faz1RegisterSecret9",
      },
    },
    {
      path: "/iletisim",
      fields: {
        name: "Faz1 Kontrol",
        email: "faz1-contact@example.test",
        message: "Faz1MesajToken gizli ileti",
      },
    },
    {
      path: "/sifremi-unuttum",
      fields: {
        email: "faz1-reset@example.test",
      },
    },
  ] as readonly NoJsFormCase[])) {
    test(`${item.path} POST ve pasif gönderim`, async ({ page }) => {
      await page.goto(item.path);
      const form = page.locator("form").first();
      await expect(form).toBeAttached();
      const domState = await page.evaluate(() => {
        const currentForm = document.querySelector("form");
        const submit = currentForm?.querySelector<HTMLButtonElement>('button[type="submit"]');
        return {
          method: currentForm?.method ?? null,
          submitDisabled: submit?.disabled ?? null,
          noticeAttached: Boolean(currentForm?.querySelector("[data-js-required-notice]")),
        };
      });
      expect(domState.method).toBe("post");
      expect(domState.submitDisabled).toBe(true);
      expect(domState.noticeAttached).toBe(true);
      await expect(page.locator("[data-js-required-notice]:visible").first()).toBeVisible();

      await page.evaluate((fields) => {
        const currentForm = document.querySelector("form");
        if (!currentForm) {
          return;
        }
        for (const [name, value] of Object.entries(fields)) {
          const control = currentForm.elements.namedItem(name);
          if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) {
            control.value = value;
          }
        }
        currentForm.submit();
      }, item.fields);
      await page.waitForTimeout(500);

      const currentUrl = new URL(page.url());
      const decodedUrl = decodeURIComponent(page.url());
      for (const [name, value] of Object.entries(item.fields)) {
        expect(currentUrl.searchParams.has(name)).toBe(false);
        expect(decodedUrl).not.toContain(value);
      }
      expect(decodedUrl).not.toContain("password=");
    });
  }

  test("/sifre-yenile JS kapalıyken şifre formu basmaz", async ({ page }) => {
    await page.goto("/sifre-yenile");
    await expect(page.locator("form")).toHaveCount(0);
  });
});

test.describe("Faz 1 P1 — kamu CTA ve çapa düzeltmeleri", () => {
  test("JS açıkken login formu hidrasyon sonrası kullanılabilir kalır", async ({ page }) => {
    await page.goto("/login");
    const form = page.locator("form").first();
    expect(await form.getAttribute("method")).toBe("post");
    const submit = form.getByRole("button", { name: "Giriş yap" });
    await expect(submit).toBeEnabled();
    await expect(form.locator("[data-js-required-notice]")).toHaveCount(0);

    await submit.click();
    await expect(page).toHaveURL(/\/login/);
    const validation = await form.locator('[name="email"]').evaluate(
      (element) => (element as HTMLInputElement).validationMessage,
    );
    expect(validation).not.toBe("");
  });

  test("ürün açıklaması CTA'ları doğrudan E-Ticaret Ürün Kartı aracını açar", async ({ page }) => {
    await page.goto("/");
    const track = page
      .locator("[data-home-tasks] li")
      .filter({ hasText: "Ürünümü Satışa Hazırla" });
    await expect(track).toBeVisible();
    expect(await track.locator("a").first().getAttribute("href")).toBe("/tezgah?tool=ecommerce");
    await track.getByRole("link", { name: "Tezgâh’ı aç" }).click();
    await expect(page).toHaveURL(/\/tezgah\?tool=ecommerce/);
    await expect(page.locator("[data-tezgah-compact-label]")).toHaveText("E-Ticaret Ürün Kartı");

    await page.goto("/fiyatlandirma");
    const pricingCta = page.getByRole("link", { name: "Ürün açıklaması oluştur" });
    await expect(pricingCta).toBeVisible();
    expect(await pricingCta.getAttribute("href")).toBe("/tezgah?tool=ecommerce");
    await pricingCta.click();
    await expect(page).toHaveURL(/\/tezgah\?tool=ecommerce/);
    await expect(page.locator("[data-tezgah-compact-label]")).toHaveText("E-Ticaret Ürün Kartı");
  });

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ] as const) {
    test(`misafir Pro çapası sabit menü payıyla açılır ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/fiyatlandirma");
      const cta = page.getByRole("link", { name: "Kayıt olmadan Pro ödeme adımına geç" });
      await expect(cta).toBeVisible();
      await cta.click();
      await expect(page).toHaveURL(/#guest-checkout-heading/);
      const heading = page.locator("#guest-checkout-heading");
      await expect(heading).toBeInViewport();
      const top = await heading.evaluate((element) => element.getBoundingClientRect().top);
      expect(top).toBeGreaterThanOrEqual(64);
      expect(top).toBeLessThan(140);
    });
  }
});
