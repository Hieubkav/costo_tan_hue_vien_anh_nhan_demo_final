import { NextRequest, NextResponse } from 'next/server';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function POST(req: NextRequest) { try { const b = await req.json(); return NextResponse.json(await getConvexClient().mutation(api.attendance.editEntry, { entryId: b.entryId as any, token: b.token, checkIn: b.checkIn, checkOut: b.checkOut, reason: b.reason })); } catch (e) { return jsonError(e); } }
export async function PATCH(req: NextRequest) {
  try {
    const b = await req.json();
    return NextResponse.json(await getConvexClient().mutation(api.attendance.editEntriesByCodeDay, {
      monthId: b.monthId as any,
      changes: b.changes ?? [],
      reason: b.reason,
    }));
  } catch (e) { return jsonError(e); }
}