import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { IconLeaf, IconShield } from "@/components/ui/icons";

/**
 * Kurumsal yol haritası kartları.
 *
 * Sadeleştirme turu: kart başlıklarındaki "Faz 2 / Faz 3 / işletimde değil" iç
 * yol haritası dili kaldırıldı; yerine tek `Yakında` rozeti geçti. Gövde tek
 * cümleye indi — müşteriye "ne zaman" değil "ne işe yarar" anlatılır.
 */
export function KurumsalRoadmapCards({ offerHref }: { offerHref: string }) {
  return (
    <div className="grid gap-4" data-kurumsal-column="roadmap">
      <Card eyebrow="YetkinHibe" title="Şirketine Özel Hibe & Destek Fırsatı">
        <p className="text-sm leading-6 text-[var(--foreground)]">
          Firma profilini girince eşleşen programın kriter uyum puanı, kapatılabilir eksikler ve üç aşamalı
          hazırlık planı açılır. Yüzde kriter karşılama puanıdır.
        </p>
        <a
          href="/panel/hibe?sekme=analiz"
          className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-emerald-800"
          data-kurumsal-hibe=""
        >
          <IconLeaf className="h-4 w-4" />
          Firma uyum analizini başlat
        </a>
      </Card>
      <Card
        eyebrow={<Badge tone="amber">Yakında</Badge>}
        title="ISO ve Kalite Doküman Denetçisi"
      >
        <p className="text-sm leading-6 text-[var(--foreground)]">
          Prosedür ve talimatlar arasındaki revizyon çelişkilerini tarar. İlgileniyorsan talebini bırak.
        </p>
        <a href={offerHref} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[var(--safir)]">
          <IconShield className="h-4 w-4" />
          Talebi bırak
        </a>
      </Card>
      <Card
        eyebrow={<Badge tone="amber">Yakında</Badge>}
        title="Şirket Beyni (Toplantı & Karar Hafızası)"
      >
        <p className="text-sm leading-6 text-[var(--foreground)]">
          Toplantı dökümlerinden yönetici özeti, alınan kararlar ve kişi bazlı aksiyon planı çıkarır.
        </p>
        <a href={offerHref} className="mt-4 inline-flex text-sm font-semibold text-[var(--safir)]">
          Talebi bırak
        </a>
      </Card>
    </div>
  );
}
