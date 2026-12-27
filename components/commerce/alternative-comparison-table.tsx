export const COMMERCE_ALTERNATIVE_COMPARISON_COLUMNS = ["Yetenek", "Manuel Excel", "Ayrı pazaryeri panelleri", "Klasik entegratör", "Yetkin Commerce"] as const;

export const COMMERCE_ALTERNATIVE_COMPARISON_ROWS: readonly (readonly [string, string, string, string, string])[] = [
  [
    "Kanal kapsamı",
    "Her kanal için ayrı dosya veya elle takip gerekir.",
    "Her kanal kendi panelinde izlenir; kendi siten ayrı kalır.",
    "Kanal kapsamı ürüne ve pakete göre değişir.",
    "Kendi siten, Trendyol, Hepsiburada, Amazon TR ve N11 aynı mağaza modelinde durur.",
  ],
  [
    "Stok ve sipariş eşitlemesi",
    "Stok ve sipariş eşleşmesi elle güncellenir.",
    "Siparişleri görmek için paneller arasında geçiş yaparsın.",
    "Eşitleme yönü ve sıklığı ürüne ve pakete göre değişir.",
    "Stok panelden kanala gider; kanal siparişi panele döner.",
  ],
  [
    "Aşırı satış koruması",
    "Defter düzeni kullanılan dosya disiplinine bağlıdır.",
    "Aşırı satış uyarısını her kanalda ayrı izlersin.",
    "Stok koruma kapsamı ürüne ve pakete göre değişir.",
    "Her stok hareketi deftere işlenir; satış stoğu eksiye düşmez.",
  ],
  [
    "Net kâr ve başabaş",
    "Komisyon, kargo ve iade etkisini ayrıca hesaplaman gerekir.",
    "Kâr görünümü kanal raporlarına dağılır.",
    "Kâr ve başabaş raporu ürüne ve pakete göre değişir.",
    "KDV, komisyon, kargo, maliyet, iade ve reklam düşülerek net kâr ve başabaş fiyat hesaplanır.",
  ],
  [
    "İnsan onaylı AI yanıt taslağı",
    "Müşteri yanıtları tamamen elle yazılır.",
    "Mesajlar her kanalın kendi ekranında yanıtlanır.",
    "Yapay zekâ desteği ürüne ve pakete göre değişir.",
    "Yanıt taslağı önerilir; sen onaylamadan müşteriye gönderilmez.",
  ],
  [
    "Günlük kâr özeti",
    "Günlük özet için ayrı tablo tutman gerekir.",
    "Kanal özetlerini her gün ayrı ayrı kontrol edersin.",
    "Bildirim ve özet kapsamı ürüne ve pakete göre değişir.",
    "Zarar eden ürün, kritik stok ve eşitleme hataları sabah özetine taşınır.",
  ],
];

export function CommerceAlternativeComparisonTable() {
  return (
    <section
      className="rounded-[var(--radius-card)] border border-[var(--border)] bg-white/75 p-5 sm:p-6"
      data-commerce-alternative-comparison=""
      aria-labelledby="commerce-alternative-comparison-heading"
    >
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--safir-deep)]">
        Alternatiflerle karşılaştır
      </p>
      <h2 id="commerce-alternative-comparison-heading" className="mt-1 text-xl font-semibold text-[var(--foreground)]">
        Manuel Excel, ayrı paneller, klasik entegratör veya Yetkin Commerce
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--muted)]">
        Bu tablo yalnız bugün canlı olan altı yeteneği karşılaştırır. Klasik entegratör satırında kapsam ürüne ve pakete göre değişir.
      </p>
      <div className="mt-4 overflow-x-auto rounded-2xl border border-[var(--border)]">
        <table className="min-w-[860px] w-full border-collapse bg-white text-left text-sm">
          <thead>
            <tr className="bg-[var(--surface-muted)]">
              {COMMERCE_ALTERNATIVE_COMPARISON_COLUMNS.map((column, index) => (
                <th
                  key={column}
                  scope="col"
                  className={
                    index === 0
                      ? "px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]"
                      : index === COMMERCE_ALTERNATIVE_COMPARISON_COLUMNS.length - 1
                        ? "px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[var(--safir-deep)]"
                        : "px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]"
                  }
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {COMMERCE_ALTERNATIVE_COMPARISON_ROWS.map((row) => (
              <tr key={row[0]} className="border-t border-[var(--border)] align-top">
                {row.map((cell, index) => (
                  index === 0 ? (
                    <th key={cell} scope="row" className="px-4 py-3 font-semibold text-[var(--foreground)]">
                      {cell}
                    </th>
                  ) : (
                    <td
                      key={cell}
                      className={
                        index === row.length - 1
                          ? "bg-emerald-50/50 px-4 py-3 leading-6 text-[var(--foreground)]"
                          : "px-4 py-3 leading-6 text-[var(--muted)]"
                      }
                    >
                      {cell}
                    </td>
                  )
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
