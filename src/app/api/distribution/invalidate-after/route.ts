import { NextRequest, NextResponse } from 'next/server';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    if (!b.monthId) return NextResponse.json({ error: 'Thiếu monthId' }, { status: 400 });
    return NextResponse.json(await getConvexClient().mutation(api.apiAdapters.invalidateDistributionAfter, {
      monthId: b.monthId as any,
      afterDisplayStep: Number(b.afterDisplayStep ?? b.step ?? 0),
    }));
  } catch (e) { return jsonError(e); }
}