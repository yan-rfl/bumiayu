/**
 * Format YYYY-MM-DD (or ISO string) into DD-MM-YYYY without timezone drift.
 */
export function formatDateDDMMYYYY(value?: string | null): string {
  if (!value) return '-';
  const raw = String(value).trim();
  // Match YYYY-MM-DD at start
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}-${match[2]}-${match[1]}`;
  }
  return raw;
}
