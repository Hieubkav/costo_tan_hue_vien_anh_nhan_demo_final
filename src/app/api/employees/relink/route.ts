import { NextRequest, NextResponse } from 'next/server';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function POST(req: NextRequest) {
  try {
    const b = await req.json().catch(() => ({}));
    if (!b.monthId) return NextResponse.json({ error: 'Thiếu monthId' }, { status: 400 });
    return NextResponse.json(await getConvexClient().mutation(api.apiAdapters.relinkEmployeeDepartments, { monthId: b.monthId as any }));
  } catch (e) { return jsonError(e); }
}