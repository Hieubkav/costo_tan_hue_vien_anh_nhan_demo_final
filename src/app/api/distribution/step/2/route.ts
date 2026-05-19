import { NextRequest, NextResponse } from 'next/server';
import { api, getConvexClient, jsonError, paged, parsePage } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
const STEP: number = 2;
async function runBatch(monthId: string) {
  const client = getConvexClient();
  let offset = 0, processed = 0, changed = 0, hasMore = true;
  while (hasMore) {
    const args = { monthId: monthId as any, offset, limit: 50 };
    const r: any = STEP === 1 ? await client.mutation(api.attendance.allocateRestDaysBatch, args)
      : STEP === 4 ? await client.mutation(api.attendance.assignShiftsBatch, args)
      : STEP === 5 ? await client.mutation(api.attendance.distributeLateOTBatch, args)
      : STEP === 6 ? await client.mutation(api.attendance.generateInOutBatch, args)
      : { processed: 0, hasMore: false };
    processed += Number(r.processed ?? 0); changed += Number(r.created ?? r.assigned ?? r.lateDistributed ?? r.generated ?? 0);
    hasMore = Boolean(r.hasMore); offset += 50;
  }
  await client.mutation(api.apiAdapters.markDistributionStep, { monthId: monthId as any, step: STEP, done: true });
  return { ok: true, step: STEP, processed, changed };
}
export async function POST(req: NextRequest) { try { const { monthId } = await req.json(); if (!monthId) return NextResponse.json({ error: 'Thiếu monthId' }, { status: 400 }); if (STEP === 2 || STEP === 3) { await getConvexClient().mutation(api.apiAdapters.markDistributionStep, { monthId: monthId as any, step: STEP, done: true }); return NextResponse.json({ ok: true, step: STEP }); } return NextResponse.json(await runBatch(monthId)); } catch (e) { return jsonError(e); } }
export async function GET(req: NextRequest) { try { const url = new URL(req.url); const monthId = url.searchParams.get('month'); if (!monthId) return NextResponse.json({ error: 'Thiếu month' }, { status: 400 }); const { page, limit, offset } = parsePage(url); const r = await getConvexClient().query(api.apiAdapters.getDistributionStep, { monthId: monthId as any, step: STEP, offset, limit }); return NextResponse.json(paged(r.data, r.total, page, limit)); } catch (e) { return jsonError(e); } }