export interface StockUnitOption {
  unit_name: string;
  conversion_qty: number;
}

/**
 * Format stock in base units into largest unit + smallest unit
 * e.g., 58 PCS (with KTN=24) -> "2 KTN + 10 PCS"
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
  const whole = Math.floor(qty / conv);
  const rem = qty % conv;

  if (whole <= 0) {
    return `${qty.toLocaleString('id-ID')} ${smallestUnit}`;
  }
  if (rem === 0) {
    return `${whole.toLocaleString('id-ID')} ${largest.unit_name} (${qty.toLocaleString('id-ID')} ${smallestUnit})`;
  }
  return `${whole.toLocaleString('id-ID')} ${largest.unit_name} + ${rem.toLocaleString('id-ID')} ${smallestUnit}`;
}
