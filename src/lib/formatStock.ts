export interface StockUnitOption {
  unit_name: string;
  conversion_qty: number;
}

/**
 * Format stock in base units into "[ratio largest] / [total smallest]"
 * e.g., 21 PCS (with KTN=12) -> "1,75 KTN / 21 PCS"
 */
export function formatMultiUnitStock(
  stockBase: number,
  units: StockUnitOption[] = [],
  baseUnit = 'PCS'
): string {
  const qty = Number(stockBase || 0);
  const smallestUnit =
    [...units].sort(
      (a, b) => Number(a.conversion_qty || 1) - Number(b.conversion_qty || 1)
    )[0]?.unit_name ||
    baseUnit ||
    'PCS';

  const largest = [...units]
    .filter((u) => Number(u.conversion_qty) > 1)
    .sort((a, b) => Number(b.conversion_qty) - Number(a.conversion_qty))[0];

  if (!largest || qty <= 0) {
    return `${qty.toLocaleString('id-ID')} ${smallestUnit}`;
  }

  const conv = Number(largest.conversion_qty);
  const ratio = qty / conv;
  const ratioStr = Number.isInteger(ratio)
    ? ratio.toLocaleString('id-ID')
    : ratio.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return `${ratioStr} ${largest.unit_name} / ${qty.toLocaleString('id-ID')} ${smallestUnit}`;
}
