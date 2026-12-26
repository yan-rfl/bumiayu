import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const moduleFilter = searchParams.get('module');
    const actionFilter = searchParams.get('action_type');
    const limitParam = Math.min(500, Math.max(20, Number(searchParams.get('limit') || 200)));

    const supabase = createAdminClient();
    let query = supabase
      .from('audit_trails')
      .select('*, user:profiles!audit_trails_user_id_fkey(id, full_name, username, role)')
      .order('timestamp', { ascending: false })
      .limit(limitParam);

    if (moduleFilter && moduleFilter !== 'ALL') {
      query = query.eq('module', moduleFilter);
    }
    if (actionFilter && actionFilter !== 'ALL') {
      query = query.eq('action_type', actionFilter);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ logs: data || [] });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
