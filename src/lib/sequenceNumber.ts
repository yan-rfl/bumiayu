import { SupabaseClient } from '@supabase/supabase-js';

/**
 * Generate sequential monthly document number: PREFIX-YYYYMM-0001
 * e.g., INV-202612-0001, SO-202612-0001, PO-202612-0001
 */
export async function getNextMonthlyDocNo(
  supabase: SupabaseClient,
  table: 'sales_orders' | 'sales_invoices',
  column: 'order_no' | 'invoice_no',
  prefix: 'SO' | 'PO' | 'INV',
  dateIso?: string,
  offset = 0
): Promise<string> {
  const baseDate = (dateIso || new Date().toISOString().split('T')[0]).split('T')[0];
  const yyyymm = baseDate.slice(0, 7).replace('-', '');
  const likePattern = `${prefix}-${yyyymm}-%`;

  const { data } = await supabase
    .from(table)
    .select(column)
    .like(column, likePattern)
    .order(column, { ascending: false })
    .limit(1);

  let lastSeq = 0;
  if (data && data.length > 0) {
    const val = String((data[0] as Record<string, unknown>)[column] || '');
    const parts = val.split('-');
    const tail = Number(parts[parts.length - 1]);
    if (!Number.isNaN(tail) && tail > 0) {
      lastSeq = tail;
    }
  }

  const nextSeq = lastSeq + 1 + offset;
  return `${prefix}-${yyyymm}-${String(nextSeq).padStart(4, '0')}`;
}
