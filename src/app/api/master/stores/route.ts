import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET() {
  try {
    const supabase = createAdminClient();
    const { data: stores, error } = await supabase
      .from('stores')
      .select('*')
      .order('name');

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const formattedStores = (stores || []).map((s: any) => ({
      ...s,
      store_type: s.store_type || (s.code?.startsWith('SUP-') ? 'SUPPLIER' : 'CUSTOMER'),
      default_sales_id: s.default_sales_id || s.created_by || null,
    }));

    return NextResponse.json({ stores: formattedStores });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, owner_name, phone_wa, address, zone_code, top_days, created_by, store_type, default_sales_id } = body;

    const normalizedType: 'CUSTOMER' | 'SUPPLIER' =
      store_type === 'SUPPLIER' ? 'SUPPLIER' : 'CUSTOMER';
    const finalZone = (zone_code || '').trim().toUpperCase() || (normalizedType === 'SUPPLIER' ? 'SUPPLIER' : '');

    if (!name || !address || !finalZone) {
      return NextResponse.json(
        { error: 'Nama mitra, alamat, dan wilayah/zona wajib diisi.' },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();

    // Generate kode unik: SUP-XXXX untuk Supplier, TK-XXXX untuk Pelanggan
    const prefix = normalizedType === 'SUPPLIER' ? 'SUP' : 'TK';
    const randomCode = `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;

    const { data: newStore, error } = await supabase
      .from('stores')
      .insert({
        code: randomCode,
        name: name.trim(),
        owner_name: owner_name?.trim() || null,
        phone_wa: phone_wa?.trim() || '08',
        address: address.trim(),
        zone_code: finalZone,
        top_days: Number(top_days || 0),
        credit_limit: 0,
        current_debt: 0,
        is_locked: false,
        created_by: default_sales_id || created_by || null,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    // Catat Audit Trail
    if (created_by) {
      await supabase.from('audit_trails').insert({
        user_id: created_by,
        action_type: 'CREATE',
        module: 'MASTER_DATA',
        record_id: randomCode,
        new_value: { name, address, zone_code: finalZone, store_type: normalizedType },
        notes: `Pendaftaran ${normalizedType === 'SUPPLIER' ? 'supplier' : 'toko pelanggan'} baru ${name} (${randomCode})`,
      });
    }

    return NextResponse.json({
      success: true,
      message: `${normalizedType === 'SUPPLIER' ? 'Supplier' : 'Toko'} ${name} (${randomCode}) berhasil didaftarkan.`,
      store: { ...newStore, store_type: normalizedType, default_sales_id: newStore.created_by || null },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
