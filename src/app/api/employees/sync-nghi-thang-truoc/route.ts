import { NextRequest, NextResponse } from 'next/server';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    if (!b.monthId) return NextResponse.json({ error: 'Thiếu monthId' }, { status: 400 });
    return NextResponse.json(await getConvexClient().mutation(api.apiAdapters.syncPrevMonthRestDays, { monthId: b.monthId as any }));
  } catch (e) { return jsonError(e); }
}
export async function GET(req: NextRequest) {
  const monthId = new URL(req.url).searchParams.get('monthId') ?? new URL(req.url).searchParams.get('month');
  return NextResponse.json({ ok: true, monthId, preview: [] });
}
