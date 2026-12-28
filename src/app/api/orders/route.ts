import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getNextMonthlyDocNo } from '@/lib/sequenceNumber';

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

    // Urutkan item di setiap faktur/order secara A-Z berdasarkan nama produk
    const sortedData = (data || []).map((order: any) => ({
      ...order,
      items: Array.isArray(order.items)
        ? [...order.items].sort((a: any, b: any) =>
            (a.product?.name || '').localeCompare(b.product?.name || '', undefined, { numeric: true })
          )
        : [],
    }));

    return NextResponse.json({ data: sortedData });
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
      order_date,
      delivery_date,
      items, // array of { product_id, product_unit_id, unit_name, quantity, conversion_qty, unit_price, total_price }
      notes,
      top_days,
      auto_approve,
      admin_id,
    } = body;

    if (!store_id || !sales_id || !items || items.length === 0) {
      return NextResponse.json({ error: 'Data pesanan tidak lengkap.' }, { status: 400 });
    }

    const supabase = createAdminClient();

    const today = new Date().toISOString().split('T')[0];

    // 0 & 1 & 3. Jalankan validasi sales_id, admin_id, data toko, dan cek faktur jatuh tempo secara PARALEL
    const [pCheckRes, adminCheckRes, storeRes, overdueRes] = await Promise.all([
      sales_id
        ? supabase.from('profiles').select('id').eq('id', sales_id).maybeSingle()
        : Promise.resolve({ data: null }),
      admin_id && admin_id !== sales_id
        ? supabase.from('profiles').select('id').eq('id', admin_id).maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.from('stores').select('id, name, is_locked, current_debt').eq('id', store_id).single(),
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

    const validAdminId =
      adminCheckRes.data?.id ||
      (admin_id === sales_id && pCheckRes.data ? validSalesId : null) ||
      validSalesId;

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

    const orderTopDays = Math.max(0, Number(top_days ?? 0) || 0);
    const cleanNotes = (notes || '').trim();
    const encodedAdminNotes = `[TOP:${orderTopDays}]${cleanNotes ? ' ' + cleanNotes : ''}`;

    const finalOrderDate = order_date || today;
    const isAutoApprove = Boolean(auto_approve);
    if (isAutoApprove) {
      orderStatus = 'APPROVED';
      holdReason = null;
    }

    // 4 & 5. Generate Nomor Pesanan Urut Bulanan (SO-YYYYMM-0001) & Insert Sales Order (dengan retry jika bentrok bersamaan)
    let order: any = null;
    let orderErr: any = null;
    let orderNo = '';
    for (let attempt = 0; attempt < 5; attempt++) {
      orderNo = await getNextMonthlyDocNo(supabase, 'sales_orders', 'order_no', 'SO', finalOrderDate, attempt);
      const res = await supabase
        .from('sales_orders')
        .insert({
          order_no: orderNo,
          store_id,
          sales_id: validSalesId,
          order_date: finalOrderDate,
          delivery_date: delivery_date || finalOrderDate,
          status: orderStatus,
          hold_reason: holdReason,
          subtotal: grandTotal,
          grand_total: grandTotal,
          admin_notes: encodedAdminNotes,
          ...(isAutoApprove
            ? {
                approved_by: validAdminId,
                approved_at: new Date().toISOString(),
              }
            : {}),
        })
        .select()
        .single();
      order = res.data;
      orderErr = res.error;
      if (!orderErr || orderErr.code !== '23505') break;
    }

    if (orderErr || !order) {
      return NextResponse.json({ error: orderErr?.message || 'Gagal menyimpan pesanan.' }, { status: 400 });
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

    if (isAutoApprove) {
      const invoiceNo = await getNextMonthlyDocNo(supabase, 'sales_invoices', 'invoice_no', 'INV', finalOrderDate);
      const dueDateObj = new Date(finalOrderDate);
      dueDateObj.setDate(dueDateObj.getDate() + orderTopDays);
      const dueDate = dueDateObj.toISOString().split('T')[0];

      // Hitung pengurangan stok per product_id
      const neededByProduct: Record<string, number> = {};
      for (const it of items) {
        const pid = it.product_id;
        neededByProduct[pid] = (neededByProduct[pid] || 0) + Number(it.quantity || 0) * Number(it.conversion_qty || 1);
      }
      const productIds = Object.keys(neededByProduct);

      const { data: stockRows } = await supabase
        .from('inventory_stocks')
        .select('product_id, stock_base_unit')
        .in('product_id', productIds);

      const stockMap = Object.fromEntries(
        (stockRows || []).map((s: { product_id: string; stock_base_unit: number }) => [s.product_id, Number(s.stock_base_unit || 0)])
      );
      const nowIso = new Date().toISOString();
      const stockUpserts = productIds.map((pid) => ({
        product_id: pid,
        stock_base_unit: Math.max(0, (stockMap[pid] || 0) - neededByProduct[pid]),
        updated_at: nowIso,
      }));

      const parallelOps: PromiseLike<any>[] = [
        supabase.from('sales_order_items').insert(orderItems),
        supabase.from('inventory_stocks').upsert(stockUpserts),
        supabase.from('sales_invoices').insert({
          invoice_no: invoiceNo,
          sales_order_id: order.id,
          store_id,
          sales_id: validSalesId,
          invoice_date: finalOrderDate,
          due_date: dueDate,
          total_amount: grandTotal,
          remaining_balance: grandTotal,
          payment_status: 'BELUM_LUNAS',
          printed_count: 0,
        }),
        supabase.from('audit_trails').insert({
          user_id: validAdminId,
          action_type: 'APPROVE',
          module: 'SALES_ORDER',
          record_id: orderNo,
          new_value: { order_no: orderNo, invoice_no: invoiceNo, store_name: store.name, grand_total: grandTotal, status: 'APPROVED' },
          notes: `Admin membuat & menyetujui faktur ${orderNo} (${invoiceNo}) untuk ${store.name}`,
        }),
      ];

      if (orderTopDays > 0) {
        const newDebt = Number(store.current_debt || 0) + grandTotal;
        parallelOps.push(
          supabase.from('stores').update({ current_debt: newDebt }).eq('id', store_id)
        );
      }

      const [itemsRes, , invRes] = await Promise.all(parallelOps);
      if (itemsRes?.error) {
        return NextResponse.json({ error: itemsRes.error.message }, { status: 400 });
      }
      if (invRes?.error) {
        return NextResponse.json({ error: invRes.error.message }, { status: 400 });
      }

      return NextResponse.json({
        success: true,
        message: `Faktur ${orderNo} berhasil disimpan & di-approve!`,
        order,
        data: order,
      });
    }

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
