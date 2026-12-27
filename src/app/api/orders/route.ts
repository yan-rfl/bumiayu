import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export const preferredRegion = 'sin1';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const date = searchParams.get('date');

    const supabase = createAdminClient();

    let query = supabase
      .from('sales_orders')
      .select(`
        *,
        store:stores(*),
        sales:profiles!sales_orders_sales_id_fkey(*),
        items:sales_order_items(
          *,
          product:products(*)
        )
      `)
      .order('created_at', { ascending: false });

    if (status && status !== 'ALL') {
      query = query.eq('status', status);
    }
    if (date) {
      query = query.eq('order_date', date);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

// Create New Sales Order (Sales Mobile PWA)
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      store_id,
      sales_id,
      delivery_date,
      items, // array of { product_id, product_unit_id, unit_name, quantity, conversion_qty, unit_price, total_price }
      notes,
      top_days,
    } = body;

    if (!store_id || !sales_id || !items || items.length === 0) {
      return NextResponse.json({ error: 'Data pesanan tidak lengkap.' }, { status: 400 });
    }

    const supabase = createAdminClient();

    const today = new Date().toISOString().split('T')[0];

    // 0 & 1 & 3. Jalankan validasi sales_id, data toko, dan cek faktur jatuh tempo secara PARALEL
    const [pCheckRes, storeRes, overdueRes] = await Promise.all([
      sales_id
        ? supabase.from('profiles').select('id').eq('id', sales_id).maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.from('stores').select('id, name, is_locked').eq('id', store_id).single(),
      supabase
        .from('sales_invoices')
        .select('id, invoice_no, due_date')
        .eq('store_id', store_id)
        .neq('payment_status', 'LUNAS')
        .lt('due_date', today),
    ]);

    let validSalesId = pCheckRes.data ? sales_id : null;
    if (!validSalesId) {
      const { data: defProfile } = await supabase
        .from('profiles')
        .select('id')
        .order('role', { ascending: false }) // utamakan 'sales' jika ada
        .limit(1)
        .maybeSingle();
      validSalesId = defProfile?.id || null;
    }
    if (!validSalesId) {
      return NextResponse.json({ error: 'Akun sales/admin belum tersedia di database.' }, { status: 400 });
    }

    const { data: store, error: storeErr } = storeRes;
    if (storeErr || !store) {
      return NextResponse.json({ error: 'Toko tidak ditemukan.' }, { status: 404 });
    }

    // 2. Hitung total
    let grandTotal = 0;
    for (const item of items) {
      grandTotal += Number(item.total_price);
    }

    // 3. Tentukan status pesanan
    const unpaidOverdue = overdueRes.data;

    let orderStatus = 'SUBMITTED';
    let holdReason = null;

    if (store.is_locked) {
      orderStatus = 'PENDING_PAYMENT';
      holdReason = 'Toko dalam status terkunci oleh Admin.';
    } else if (unpaidOverdue && unpaidOverdue.length > 0) {
      orderStatus = 'PENDING_PAYMENT';
      holdReason = `Terdapat faktur lewat jatuh tempo (${unpaidOverdue.map((i) => i.invoice_no).join(', ')}).`;
    }

    // 4. Generate Nomor Pesanan SO-YYYYMMDD-XXXX
    const dateStr = today.replace(/-/g, '');
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const orderNo = `SO-${dateStr}-${randomSuffix}`;

    const orderTopDays = Math.max(0, Number(top_days ?? 0) || 0);
    const cleanNotes = (notes || '').trim();
    const encodedAdminNotes = `[TOP:${orderTopDays}]${cleanNotes ? ' ' + cleanNotes : ''}`;

    // 5. Insert Sales Order
    const { data: order, error: orderErr } = await supabase
      .from('sales_orders')
      .insert({
        order_no: orderNo,
        store_id,
        sales_id: validSalesId,
        order_date: today,
        delivery_date: delivery_date || today,
        status: orderStatus,
        hold_reason: holdReason,
        subtotal: grandTotal,
        grand_total: grandTotal,
        admin_notes: encodedAdminNotes,
      })
      .select()
      .single();

    if (orderErr) {
      return NextResponse.json({ error: orderErr.message }, { status: 400 });
    }

    // 6. Insert Order Items
    const orderItems = items.map((it: {
      product_id: string;
      product_unit_id: string;
      unit_name: string;
      quantity: number;
      conversion_qty: number;
      unit_price: number;
      total_price: number;
    }) => ({
      sales_order_id: order.id,
      product_id: it.product_id,
      product_unit_id: it.product_unit_id,
      unit_name: it.unit_name,
      quantity: it.quantity,
      original_quantity: it.quantity,
      conversion_qty: it.conversion_qty,
      unit_price: it.unit_price,
      total_price: it.total_price,
    }));

    // 6 & 7. Insert Order Items + Audit Trail secara PARALEL
    const [{ error: itemsErr }] = await Promise.all([
      supabase.from('sales_order_items').insert(orderItems),
      supabase.from('audit_trails').insert({
        user_id: validSalesId,
        action_type: 'CREATE',
        module: 'SALES_ORDER',
        record_id: orderNo,
        new_value: { order_no: orderNo, store_name: store.name, grand_total: grandTotal, status: orderStatus },
        notes: `Sales membuat pesanan untuk ${store.name}`,
      }),
    ]);

    if (itemsErr) {
      return NextResponse.json({ error: itemsErr.message }, { status: 400 });
    }

    return NextResponse.json({ success: true, order, data: order });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
