import { NextRequest, NextResponse } from 'next/server';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    if (!b.monthId || !b.field) return NextResponse.json({ error: 'Thiếu monthId hoặc field' }, { status: 400 });
    return NextResponse.json(await getConvexClient().mutation(api.apiAdapters.bulkSetEmployeeField, {
      monthId: b.monthId as any,
      ids: (b.ids ?? b.employeeIds ?? []).map((id: string) => id as any),
      field: b.field,
      value: b.value ?? null,
    }));
  } catch (e) { return jsonError(e); }
}