import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getNextMonthlyDocNo } from '@/lib/sequenceNumber';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const { action, admin_id, items, admin_notes, bypass_token, top_days, sales_id, store_id } = body;

    const supabase = createAdminClient();

    // Ambil data pesanan saat ini
    const { data: order, error: fetchErr } = await supabase
      .from('sales_orders')
      .select('*, store:stores(*), items:sales_order_items(*)')
      .eq('id', id)
      .single();

    if (fetchErr || !order) {
      return NextResponse.json({ error: 'Pesanan tidak ditemukan.' }, { status: 404 });
    }

    // =========================================================================
    // AKSI 1: EDIT KUANTITAS ITEM / TAMBAH PRODUK BARU KE PESANAN
    // =========================================================================
    if (action === 'EDIT_ITEMS') {
      if (!items || !Array.isArray(items)) {
        return NextResponse.json({ error: 'Daftar item tidak valid.' }, { status: 400 });
      }

      // 0. Hitung base qty lama per produk (untuk penyesuaian stok jika order sudah APPROVED / retur)
      const oldBaseByProduct: Record<string, number> = {};
      for (const oldIt of order.items || []) {
        const pid = oldIt.product_id;
        const baseQty = Number(oldIt.quantity || 0) * Number(oldIt.conversion_qty || 1);
        oldBaseByProduct[pid] = (oldBaseByProduct[pid] || 0) + baseQty;
      }

      // 1. Dapatkan ID item yang dikirim
      const incomingItemIds = items.map((it: any) => it.id).filter(Boolean);

      // 2. Hapus item di database yang tidak ada lagi di daftar baru
      if (order.items && order.items.length > 0) {
        for (const oldIt of order.items) {
          if (!incomingItemIds.includes(oldIt.id)) {
            await supabase.from('sales_order_items').delete().eq('id', oldIt.id);
          }
        }
      }

      let newGrandTotal = 0;
      for (const item of items) {
        newGrandTotal += Number(item.total_price);

        if (item.id) {
          // Update item pesanan lama (mendukung ganti produk, satuan, qty, dan harga)
          await supabase
            .from('sales_order_items')
            .update({
              product_id: item.product_id,
              product_unit_id: item.product_unit_id,
              unit_name: item.unit_name,
              quantity: item.quantity,
              conversion_qty: item.conversion_qty || 1,
              unit_price: item.unit_price,
              total_price: item.total_price,
            })
            .eq('id', item.id);
        } else {
          // Insert item baru yang ditambahkan oleh Owner / Sales
          await supabase.from('sales_order_items').insert({
            sales_order_id: id,
            product_id: item.product_id,
            product_unit_id: item.product_unit_id,
            unit_name: item.unit_name,
            quantity: item.quantity,
            original_quantity: item.quantity,
            conversion_qty: item.conversion_qty || 1,
            unit_price: item.unit_price,
            total_price: item.total_price,
          });
        }
      }

      const prevTopMatch = typeof order.admin_notes === 'string' ? order.admin_notes.match(/\[TOP:(\d+)\]/) : null;
      const oldTopDays = prevTopMatch ? Number(prevTopMatch[1]) : 0;
      const newTopDays =
        top_days !== undefined && top_days !== null
          ? Math.max(0, Number(top_days) || 0)
          : oldTopDays;

      const rawNotes = (admin_notes || '').replace(/\[TOP:\d+\]\s*/g, '').trim();
      const preservedAdminNotes = rawNotes ? `[TOP:${newTopDays}] ${rawNotes}` : `[TOP:${newTopDays}]`;

      // Update total SO, flag edited, sales_id, dan store_id jika diganti
      const newStoreId = store_id || order.store_id;
      const orderUpdatePayload: Record<string, any> = {
        subtotal: newGrandTotal,
        grand_total: newGrandTotal,
        is_edited_by_admin: true,
        admin_notes: preservedAdminNotes,
        updated_at: new Date().toISOString(),
      };
      if (sales_id) {
        orderUpdatePayload.sales_id = sales_id;
      }
      if (store_id) {
        orderUpdatePayload.store_id = store_id;
      }

      await supabase
        .from('sales_orders')
        .update(orderUpdatePayload)
        .eq('id', id);

      const computeDueDate = (baseDateStr?: string | null) => {
        const d = baseDateStr ? new Date(baseDateStr) : new Date();
        d.setDate(d.getDate() + newTopDays);
        return d.toISOString().split('T')[0];
      };

      // Sinkronkan juga ke sales_invoices, stok gudang, dan piutang toko jika order sudah APPROVED (retur / penyesuaian)
      if (order.status === 'APPROVED') {
        const newBaseByProduct: Record<string, number> = {};
        for (const it of items) {
          const pid = it.product_id;
          const baseQty = Number(it.quantity || 0) * Number(it.conversion_qty || 1);
          newBaseByProduct[pid] = (newBaseByProduct[pid] || 0) + baseQty;
        }

        const affectedProductIds = Array.from(
          new Set([...Object.keys(oldBaseByProduct), ...Object.keys(newBaseByProduct)])
        );

        await Promise.all(
          affectedProductIds.map(async (pid) => {
            const diff = (oldBaseByProduct[pid] || 0) - (newBaseByProduct[pid] || 0);
            if (diff === 0) return;
            const { data: st } = await supabase
              .from('inventory_stocks')
              .select('stock_base_unit')
              .eq('product_id', pid)
              .maybeSingle();
            const curStock = st ? Number(st.stock_base_unit) : 0;
            await supabase.from('inventory_stocks').upsert({
              product_id: pid,
              stock_base_unit: curStock + diff,
              updated_at: new Date().toISOString(),
            });
          })
        );

        const { data: existingInv } = await supabase
          .from('sales_invoices')
          .select('id, paid_amount, invoice_date')
          .eq('sales_order_id', id)
          .maybeSingle();

        if (existingInv) {
          const paidAmt = Number(existingInv.paid_amount || 0);
          const newRemaining = Math.max(0, newGrandTotal - paidAmt);
          const newPayStatus =
            newRemaining <= 0 ? 'LUNAS' : paidAmt > 0 ? 'SEBAGIAN' : 'BELUM_LUNAS';

          await supabase
            .from('sales_invoices')
            .update({
              total_amount: newGrandTotal,
              remaining_balance: newRemaining,
              payment_status: newPayStatus,
              due_date: computeDueDate(existingInv.invoice_date || order.order_date),
              store_id: newStoreId,
              ...(sales_id ? { sales_id } : {}),
              updated_at: new Date().toISOString(),
            })
            .eq('id', existingInv.id);
        }

        if (order.store) {
          const oldDebtContribution = oldTopDays > 0 ? Number(order.grand_total || 0) : 0;
          const newDebtContribution = newTopDays > 0 ? newGrandTotal : 0;
          if (newStoreId === order.store_id) {
            const debtDelta = newDebtContribution - oldDebtContribution;
            if (debtDelta !== 0) {
              const updatedDebt = Math.max(0, Number(order.store.current_debt || 0) + debtDelta);
              await supabase
                .from('stores')
                .update({ current_debt: updatedDebt })
                .eq('id', order.store_id);
            }
          } else {
            // Toko diganti: kurangi hutang toko lama & tambah hutang toko baru jika kredit
            if (oldDebtContribution > 0) {
              const oldStoreDebt = Math.max(0, Number(order.store.current_debt || 0) - oldDebtContribution);
              await supabase.from('stores').update({ current_debt: oldStoreDebt }).eq('id', order.store_id);
            }
            if (newDebtContribution > 0) {
              const { data: targetStore } = await supabase
                .from('stores')
                .select('current_debt')
                .eq('id', newStoreId)
                .maybeSingle();
              const newStoreDebt = Number(targetStore?.current_debt || 0) + newDebtContribution;
              await supabase.from('stores').update({ current_debt: newStoreDebt }).eq('id', newStoreId);
            }
          }
        }
      } else {
        await supabase
          .from('sales_invoices')
          .update({
            total_amount: newGrandTotal,
            remaining_balance: newGrandTotal,
            due_date: computeDueDate(order.order_date),
            store_id: newStoreId,
            ...(sales_id ? { sales_id } : {}),
            updated_at: new Date().toISOString(),
          })
          .eq('sales_order_id', id);
      }

      // Audit trail
      if (admin_id) {
        await supabase.from('audit_trails').insert({
          user_id: admin_id,
          action_type: 'UPDATE',
          module: 'SALES_ORDER',
          record_id: order.order_no,
          new_value: { items_count: items.length, grand_total: newGrandTotal, reason: admin_notes },
          notes: `Pengguna mengedit kuantitas / item pesanan ${order.order_no}`,
        });
      }

      return NextResponse.json({ success: true, message: 'Pesanan berhasil disesuaikan.' });
    }

    // =========================================================================
    // AKSI 2: APPROVE ORDER & POTONG STOK FISIK & BUAT FAKTUR PENJUALAN
    // =========================================================================
    if (action === 'APPROVE') {
      if (order.status === 'APPROVED') {
        return NextResponse.json({ error: 'Pesanan sudah disetujui sebelumnya.' }, { status: 400 });
      }

      const today = new Date().toISOString().split('T')[0];

      // 1. Cek & Potong Stok Fisik di inventory_stocks
      for (const it of order.items) {
        const totalBaseUnitNeeded = it.quantity * it.conversion_qty;

        // Ambil stok sekarang
        const { data: stockData } = await supabase
          .from('inventory_stocks')
          .select('stock_base_unit')
          .eq('product_id', it.product_id)
          .single();

        const currentStock = stockData ? stockData.stock_base_unit : 0;
        const newStock = Math.max(0, currentStock - totalBaseUnitNeeded);

        await supabase
          .from('inventory_stocks')
          .upsert({
            product_id: it.product_id,
            stock_base_unit: newStock,
            updated_at: new Date().toISOString(),
          });
      }

      // 2. Generate Nomor Faktur Urut Bulanan INV-YYYYMM-0001
      const invoiceNo = await getNextMonthlyDocNo(
        supabase,
        'sales_invoices',
        'invoice_no',
        'INV',
        order.order_date || today
      );

      // 3. Tentukan jatuh tempo berdasarkan TOP pesanan (default 0 = Tunai/Cash)
      const topMatch = typeof order.admin_notes === 'string' ? order.admin_notes.match(/\[TOP:(\d+)\]/) : null;
      const topDays = topMatch ? Number(topMatch[1]) : 0;
      const dueDateObj = new Date();
      dueDateObj.setDate(dueDateObj.getDate() + topDays);
      const dueDate = dueDateObj.toISOString().split('T')[0];

      // Validasi admin_id agar sesuai dengan tabel profiles
      let validAdminId = admin_id;
      if (admin_id) {
        const { data: pCheck } = await supabase.from('profiles').select('id').eq('id', admin_id).maybeSingle();
        if (!pCheck) validAdminId = null;
      }
      if (!validAdminId) {
        const { data: defProfile } = await supabase.from('profiles').select('id').limit(1).maybeSingle();
        validAdminId = defProfile?.id;
      }

      // 4. Cek atau Buat Faktur Penjualan (sales_invoices)
      const { data: existingInvoice } = await supabase
        .from('sales_invoices')
        .select('*')
        .eq('sales_order_id', order.id)
        .maybeSingle();

      let finalInvoice = existingInvoice;
      if (!existingInvoice) {
        const { data: createdInv, error: invErr } = await supabase
          .from('sales_invoices')
          .insert({
            invoice_no: invoiceNo,
            sales_order_id: order.id,
            store_id: order.store_id,
            sales_id: order.sales_id,
            invoice_date: today,
            due_date: dueDate,
            total_amount: order.grand_total,
            remaining_balance: order.grand_total,
            payment_status: 'BELUM_LUNAS',
            printed_count: 0,
          })
          .select()
          .single();

        if (invErr) {
          return NextResponse.json({ error: invErr.message }, { status: 400 });
        }
        finalInvoice = createdInv;
      } else {
        await supabase
          .from('sales_invoices')
          .update({
            total_amount: order.grand_total,
            remaining_balance: order.grand_total,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existingInvoice.id);
      }

      // 5. Tambah saldo piutang toko jika bukan cash lunas
      if (topDays > 0) {
        const newDebt = Number(order.store.current_debt || 0) + Number(order.grand_total);
        await supabase
          .from('stores')
          .update({ current_debt: newDebt })
          .eq('id', order.store_id);
      }

      // 6. Update status sales_order menjadi APPROVED
      await supabase
        .from('sales_orders')
        .update({
          status: 'APPROVED',
          approved_by: validAdminId,
          approved_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);

      // 7. Catat Audit Trail
      if (validAdminId) {
        await supabase.from('audit_trails').insert({
          user_id: validAdminId,
          action_type: 'APPROVE',
          module: 'SALES_ORDER',
          record_id: order.order_no,
          new_value: { invoice_no: finalInvoice?.invoice_no || invoiceNo, status: 'APPROVED' },
          notes: `Admin menyetujui pesanan ${order.order_no} dan menerbitkan faktur ${finalInvoice?.invoice_no || invoiceNo}`,
        });
      }

      return NextResponse.json({
        success: true,
        message: 'Pesanan berhasil disetujui, stok dipotong, dan faktur terbit.',
        invoice: finalInvoice,
      });
    }

    // =========================================================================
    // AKSI 3: BYPASS TOKEN ADMIN (IZINKAN ORDER TOKO YANG OVER LIMIT / TERKUNCI)
    // =========================================================================
    if (action === 'BYPASS_CREDIT') {
      await supabase
        .from('sales_orders')
        .update({
          status: 'SUBMITTED',
          bypass_token: bypass_token || 'APPROVED_BY_OWNER',
          admin_notes: admin_notes || 'Diberikan dispensasi kredit oleh Owner.',
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);

      return NextResponse.json({ success: true, message: 'Dispensasi kredit berhasil diberikan.' });
    }

    // =========================================================================
    // AKSI 4: REJECT ORDER
    // =========================================================================
    if (action === 'REJECT') {
      await supabase
        .from('sales_orders')
        .update({
          status: 'REJECTED',
          admin_notes: admin_notes || 'Pesanan ditolak oleh Admin.',
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);

      return NextResponse.json({ success: true, message: 'Pesanan ditolak.' });
    }

    return NextResponse.json({ error: 'Aksi tidak dikenali.' }, { status: 400 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const admin_id = searchParams.get('admin_id');

    const supabase = createAdminClient();

    const { data: order, error: fetchErr } = await supabase
      .from('sales_orders')
      .select('*, store:stores(*), items:sales_order_items(*)')
      .eq('id', id)
      .single();

    if (fetchErr || !order) {
      return NextResponse.json({ error: 'Faktur / pesanan tidak ditemukan.' }, { status: 404 });
    }

    const isPurchase =
      order.order_no?.startsWith('PO-') ||
      (typeof order.admin_notes === 'string' && order.admin_notes.includes('[FAKTUR_PEMBELIAN_STOK]'));

    if (order.status === 'APPROVED') {
      // Kembalikan stok gudang
      const baseByProduct: Record<string, number> = {};
      for (const it of order.items || []) {
        const pid = it.product_id;
        const baseQty = Number(it.quantity || 0) * Number(it.conversion_qty || 1);
        baseByProduct[pid] = (baseByProduct[pid] || 0) + baseQty;
      }

      await Promise.all(
        Object.entries(baseByProduct).map(async ([pid, qty]) => {
          const { data: st } = await supabase
            .from('inventory_stocks')
            .select('stock_base_unit')
            .eq('product_id', pid)
            .maybeSingle();
          const curStock = st ? Number(st.stock_base_unit) : 0;
          const nextStock = isPurchase ? Math.max(0, curStock - qty) : curStock + qty;
          await supabase.from('inventory_stocks').upsert({
            product_id: pid,
            stock_base_unit: nextStock,
            updated_at: new Date().toISOString(),
          });
        })
      );

      // Hapus invoice terkait + payments + sesuaikan piutang toko
      const { data: existingInv } = await supabase
        .from('sales_invoices')
        .select('id, remaining_balance')
        .eq('sales_order_id', id)
        .maybeSingle();

      if (existingInv) {
        await supabase.from('payments').delete().eq('invoice_id', existingInv.id);

        const topMatch = typeof order.admin_notes === 'string' ? order.admin_notes.match(/\[TOP:(\d+)\]/) : null;
        const topDays = topMatch ? Number(topMatch[1]) : 0;
        if (topDays > 0 && order.store && Number(existingInv.remaining_balance || 0) > 0) {
          const updatedDebt = Math.max(
            0,
            Number(order.store.current_debt || 0) - Number(existingInv.remaining_balance || 0)
          );
          await supabase.from('stores').update({ current_debt: updatedDebt }).eq('id', order.store_id);
        }

        await supabase.from('sales_invoices').delete().eq('id', existingInv.id);
      }
    }

    const { error: delErr } = await supabase.from('sales_orders').delete().eq('id', id);
    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 400 });
    }

    if (admin_id) {
      await supabase.from('audit_trails').insert({
        user_id: admin_id,
        action_type: 'DELETE',
        module: 'SALES_ORDER',
        record_id: order.order_no,
        old_value: { order_no: order.order_no, store_name: order.store?.name, grand_total: order.grand_total, status: order.status },
        notes: `Admin menghapus faktur/pesanan ${order.order_no}`,
      });
    }

    return NextResponse.json({ success: true, message: `Faktur ${order.order_no} berhasil dihapus.` });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
