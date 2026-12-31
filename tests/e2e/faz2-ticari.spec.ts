import { expect, test, type Page } from "@playwright/test";

async function dismissCookieBanner(page: Page) {
  const necessary = page.getByRole("button", { name: /^(Sadece )?Zorunlu$/u });
  if ((await necessary.count()) > 0) {
    await necessary.click();
  }
}

test.describe("Faz 2 P1-01 — ana sayfa ilk ekran eylemleri", () => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ] as const) {
    test(`deneme ve kartsız hesaplayıcı yolları tıklanabilir ${viewport.width}x${viewport.height}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.goto("/");
      await dismissCookieBanner(page);

      const primary = page.getByRole("link", { name: "Planını seç" });
      await expect(primary).toBeVisible();
      await expect(primary).toHaveAttribute("href", "/e-ticaret#eticaret-planlar");
      await primary.click();
      await expect(page).toHaveURL(/\/e-ticaret#eticaret-planlar$/);

      await page.goto("/");
      await dismissCookieBanner(page);
      const freeTool = page.getByRole("link", { name: "Kartsız kâr hesapla" });
      await expect(freeTool).toBeVisible();
      await expect(freeTool).toHaveAttribute("href", "/pazaryeri-kar-hesaplama");
      await freeTool.click();
      await expect(page).toHaveURL(/\/pazaryeri-kar-hesaplama$/);
      await expect(page.getByRole("button", { name: "Kârı ve kart taslağını gör" })).toBeVisible();
    });
  }
});

test.describe("Faz 2 P1-02 — seçili plan sürekliliği ve çapa", () => {
  for (const plan of ["starter", "growth", "scale"] as const) {
    test(`${plan} kartı vurgulanır ve giriş next yolu planı korur`, async ({ page }) => {
      await page.goto(`/e-ticaret?plan=${plan}`);
      await dismissCookieBanner(page);
      const card = page.locator(`#commerce-${plan}`);
      await expect(card).toBeVisible();
      await expect(card.getByText("Seçili plan", { exact: true })).toBeVisible();
      await expect(page.getByText("Seçili plan", { exact: true })).toHaveCount(1);

      const ctaName = plan === "starter"
        ? /Başlangıç Planını Başlat/u
        : plan === "growth"
          ? /Büyüme Planını Başlat/u
          : /Kurumsal Planı Başlat/u;
      const cta = card.getByRole("link", { name: ctaName });
      await expect(cta).toBeVisible();
      await cta.click();
      await expect(page).toHaveURL(/\/login\?next=/u);
      expect(new URL(page.url()).searchParams.get("next")).toBe(`/panel/e-ticaret?plan=${plan}`);
    });
  }

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ] as const) {
    test(`doğrudan çapa açılışı üst menü payıyla iner ${viewport.width}x${viewport.height}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/e-ticaret#eticaret-planlar");
      const heading = page.locator("#eticaret-planlar");
      await expect(heading).toBeInViewport();
      await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
      const measurement = await heading.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom, scrollY: window.scrollY };
      });
      expect(measurement.scrollY).toBeGreaterThan(100);
      expect(measurement.top).toBeGreaterThanOrEqual(64);
      expect(measurement.top).toBeLessThan(170);
      expect(measurement.bottom).toBeGreaterThan(measurement.top);
    });
  }
});

test.describe("Faz 2 P1-04 — ücretsiz araç köprüleri", () => {
  test("Hepsiburada kâr sonucu Tezgâh ürün kartında aynı kanalı açar", async ({ page }) => {
    await page.goto("/pazaryeri-kar-hesaplama");
    await dismissCookieBanner(page);
    await page.locator('select[name="marketplace"]').selectOption("hepsiburada");
    await page.getByLabel("Ürün adı").fill("Çelik termos");
    await page.getByLabel("Satış fiyatı (KDV dahil)").fill("500");
    await page.getByLabel("Ürün alış maliyeti").fill("250");
    await page.getByLabel("Kargo / desi gideri").fill("45");
    await page.getByRole("button", { name: "Kârı ve kart taslağını gör" }).click();

    const bridge = page.getByRole("link", { name: "Aynı girdilerle Tezgâh’ta tam kartı üret" });
    await expect(bridge).toBeVisible();
    await expect(bridge).toHaveAttribute("href", /market=hepsiburada/u);
    await bridge.click();
    await expect(page).toHaveURL(/\/tezgah\?/u);
    expect(new URL(page.url()).searchParams.get("market")).toBe("hepsiburada");
    await expect(page.locator('select[name="market"]')).toHaveValue("hepsiburada");
  });

  test("desi sonucu kargo tutarını kâr hesaplayıcıya düzenlenebilir taşır", async ({ page }) => {
    await page.goto("/kargo-desi-hesaplama");
    await dismissCookieBanner(page);
    await page.getByLabel("En (cm)").fill("30");
    await page.getByLabel("Boy (cm)").fill("20");
    await page.getByLabel("Yükseklik (cm)").fill("10");
    await page.getByLabel("Gerçek ağırlık (kg)").fill("0");
    await page.getByRole("button", { name: "Desi ve kargoyu gör" }).click();

    const profit = page.getByRole("link", { name: "Pazaryeri kâr hesaplama" });
    await expect(profit).toBeVisible();
    await expect(profit).toHaveAttribute("href", "/pazaryeri-kar-hesaplama?cargo=74.90");
    await profit.click();
    await expect(page).toHaveURL(/\/pazaryeri-kar-hesaplama\?cargo=74\.90$/u);

    const cargo = page.getByLabel("Kargo / desi gideri");
    await expect(cargo).toHaveValue("74.90");
    await cargo.fill("80");
    await expect(cargo).toHaveValue("80");
  });
});

test.describe("Faz 2 P1-04 — tetkik kota yolu", () => {
  test("kamu tetkik 402 uyarısı Tezgâh bağlantısı verir", async ({ page }) => {
    await page.route("**/api/tezgah/tetkik/publish", async (route) => {
      await route.fulfill({
        status: 402,
        contentType: "application/json",
        body: JSON.stringify({ ok: false, error: "Bu alan adı için ücretsiz analiz hakkı doldu." }),
      });
    });
    await page.goto("/tetkik");
    await dismissCookieBanner(page);
    await page.getByLabel("Site adresi").fill("https://ornek.com");
    await page.getByRole("button", { name: "Analizi Başlat" }).click();

    await expect(page.locator("[data-public-tetkik-error]")).toContainText("ücretsiz analiz hakkı doldu");
    const bridge = page.getByRole("link", { name: "Tezgâh’ta krediyle devam et" });
    await expect(bridge).toBeVisible();
    await expect(bridge).toHaveAttribute("href", "/tezgah?tool=tetkik");
    await bridge.click();
    await expect(page).toHaveURL(/\/tezgah\?tool=tetkik$/u);
  });

  test("Tezgâh tetkik remaining=0 duvarında misafir Pro teklifi görünmez", async ({ page }) => {
    await page.route(/\/api\/tezgah\/quota\?tool=tetkik/u, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          data: { remaining: 0, limit: 1, guest: true, lane: "FREE_DAILY" },
        }),
      });
    });
    await page.goto("/tezgah?tool=tetkik");
    await dismissCookieBanner(page);

    const wall = page.locator("[data-tezgah-guest-convert]");
    await expect(wall).toBeVisible();
    await expect(wall).toContainText("Bugünkü ücretsiz hakkın doldu");
    await expect(wall.getByRole("link", { name: "Ücretsiz kayıt ol" })).toBeVisible();
    await expect(wall.getByText("Kayıt Olmadan Hemen Pro", { exact: true })).toHaveCount(0);
    await expect(wall.getByRole("button", { name: /Tezgâh Pro/u })).toHaveCount(0);
  });
});
