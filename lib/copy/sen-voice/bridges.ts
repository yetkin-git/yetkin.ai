import { parseBridgePozisyon } from "@/lib/kernel/contextual-bridge-params";

/** Rail SEN aksı — odalar arası bağlamsal geçiş köprüleri. */

/**
 * Kurumsal → Tezgâh. Aktif ilanın adı varsa `pozisyon` taşınır.
 * Ad sanitize edilmezse (kısa, PII) parametre düşer; kaynak kalır.
 */
export function kurumsalTezgahHref(position?: string | null): string {
  const params = new URLSearchParams({ kaynak: "kurumsal" });
  const pozisyon = parseBridgePozisyon(position ?? null);
  if (pozisyon) {
    params.set("pozisyon", pozisyon);
  }
  return `/tezgah?${params.toString()}`;
}

export const BRIDGES_SEN = {
  eyebrow: "Sonraki adım",
  ecommerce: {
    title: "Mağaza operasyonundan sonraki adım",
    body: "Ürün metnini Tezgâh'ta üret, ihracat desteğini tara veya e-ticaret ekibin için ilan aç.",
    tezgah: {
      label: "Tezgâh",
      cta: "Ürün metnini Tezgâh'ta üret",
      href: "/tezgah?tool=ecommerce&kaynak=e-ticaret",
    },
    hibe: {
      label: "YetkinHibe",
      cta: "Mağazan için ihracat ve dijitalleşme hibelerini tara",
      href: "/panel/hibe?kaynak=e-ticaret",
    },
    kurumsal: {
      label: "Kurumsal",
      cta: "E-ticaret operasyon ekibi için ilan aç",
      href: "/kurumsal/ilanlar?pozisyon=E-Ticaret+Operasyon+Sorumlusu&kaynak=e-ticaret&uzmanlik=ECOMMERCE",
    },
  },
  hibe: {
    title: "Hibe dosyasından sonraki adım",
    body: "Proje metnini Tezgâh'ta taslakla, rozetli uzmanı incele veya teşvik uzmanı ilanı aç.",
    tezgah: {
      label: "Tezgâh",
      cta: "Proje özeti ve bütçe gerekçesi taslağını 30 saniyede üret",
      href: "/tezgah?kaynak=hibe",
    },
    vitrin: {
      label: "Yetenek Vitrini",
      cta: "Proje ekibin için rozetli uzmanları incele",
      href: "/career/vitrin?dikey=grant",
    },
    kurumsal: {
      label: "Kurumsal",
      cta: "Teşvik ve proje uzmanı ilanı aç",
      href: "/kurumsal/ilanlar?pozisyon=Teşvik+ve+Proje+Uzmanı&kaynak=hibe&uzmanlik=GRANT",
    },
  },
  kurumsal: {
    title: "İlan ve elemeden sonraki adım",
    body: "Adayları puanladıktan sonra mülakat sorularını hazırla, öne çıkan profilleri incele veya istihdam desteklerini kontrol et.",
    tezgah: {
      label: "Tezgâh",
      cta: "Mülakat sorularını hazırla",
      href: "/tezgah?kaynak=kurumsal",
    },
    hibe: {
      label: "YetkinHibe",
      cta: "İstihdam desteklerini kontrol et",
      href: "/panel/hibe?kaynak=kurumsal",
    },
    vitrin: {
      label: "Yetenek Vitrini",
      cta: "Öne çıkan profilleri incele",
      href: "/career/vitrin",
    },
  },
  career: {
    title: "Rozet ve sınavdan sonraki adım",
    body: "YetkinCV puanınla açık ilanlara başvur veya kendi mağazanı kur.",
    ilan: {
      label: "Açık ilanlar",
      cta: "YetkinCV puanınla eşleşen açık ilanlara başvur",
      href: "/ilan",
    },
    ecommerce: {
      label: "E-Ticaret",
      cta: "Kendi markanı ve mağazanı kur",
      href: "/panel/e-ticaret",
    },
  },
  /**
   * Faz 2 CRO — kamu vitrin sayfaları arası köprüler. Panel preset'lerinden
   * ayrıdır: hedefler korumalı kokpit değil herkese açık vitrin yollarıdır,
   * böylece oturumsuz ziyaretçi giriş duvarına çarpmaz.
   */
  vitrin: {
    /** `/tezgah` misafir/genel görünümü → E-Ticaret + YetkinHibe. */
    tezgah: {
      title: "Tezgâh çıktısından sonraki adım",
      body: "Ürettiğin metni satış kanalına taşı veya işletmen için hibe çağrılarını tara.",
      ecommerce: {
        label: "E-Ticaret",
        cta: "Ürün metnini pazaryeri panelinde sat",
        href: "/e-ticaret?kaynak=tezgah",
      },
      hibe: {
        label: "YetkinHibe",
        cta: "İşletmen için açık hibe çağrılarını tara",
        href: "/hibe?kaynak=tezgah",
      },
    },
    /** `/hibe` kamu vitrini → Tezgâh + E-Ticaret. */
    hibe: {
      title: "Hibe taramasından sonraki adım",
      body: "Proje metnini Tezgâh'ta taslakla veya ürünlerini satış kanalında yönet.",
      tezgah: {
        label: "Tezgâh",
        cta: "Proje özetini Tezgâh'ta taslakla",
        href: "/tezgah?kaynak=hibe",
      },
      ecommerce: {
        label: "E-Ticaret",
        cta: "Ürünlerini pazaryeri panelinde yönet",
        href: "/e-ticaret?kaynak=hibe",
      },
    },
  },
  tezgahHint: {
    hibe: {
      title: "Hibe köprüsü",
      body: "Proje özeti ve bütçe gerekçesi için teklif yazıcı hazır. İhtiyacı düzenle, «Üret»e bas.",
      jobPostSeed:
        "Hibe proje özeti ve bütçe gerekçesi taslağı üret. Kapsam, hedefler, kalemler ve gerekçe maddelerini net yaz.",
      expertiseSeed: "Hibe / proje danışmanlığı",
    },
    kurumsal: {
      title: "Kurumsal köprüsü",
      body: "Yapılandırılmış mülakat soruları için teklif yazıcı hazır. Pozisyonu ekle, «Üret»e bas.",
      jobPostSeed:
        "Bu pozisyon için yapılandırılmış mülakat soruları üret. Yetkinlik bazlı, puanlanabilir ve tarafsız soru seti yaz.",
      expertiseSeed: "İK / mülakat tasarımı",
    },
  },
  /**
   * Denetim (443363f4): `/panel/hibe?kaynak=…` hedefi parametreyi yutuyordu.
   * Formun üstünde basılan bağlam notu burada durur — kopya sahipliği
   * `lib/copy`'dadır ve `verify:sen-axis` bu klasörü tarar.
   *
   * Not **bağlantı içermez**. Kaynağa geri link vermek köprüyü döngüye
   * çevirirdi (E-Ticaret → Hibe → E-Ticaret).
   */
  hibeContext: {
    ecommerce: {
      eyebrow: "E-Ticaret köprüsü",
      body: "Sektörün perakende olarak seçildi. İhracatını kendin beyan et. Çalışan sayısı ve şirket yaşı mağazadan gelmez; sen yaz.",
    },
    kurumsal: {
      eyebrow: "Kurumsal köprüsü",
      body: "Ar-Ge yatırım odağı önceden seçildi. Faaliyet alanı, il ve işletme türünü doldurunca istihdam ve Ar-Ge destekleri eşleşir.",
    },
  },
} as const;
