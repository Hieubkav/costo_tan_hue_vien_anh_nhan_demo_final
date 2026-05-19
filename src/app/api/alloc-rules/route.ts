import { NextRequest, NextResponse } from 'next/server';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function GET(req: NextRequest) { try { const monthId = new URL(req.url).searchParams.get('month'); if (!monthId) return NextResponse.json([]); return NextResponse.json(await getConvexClient().query(api.apiAdapters.listAllocRules, { monthId: monthId as any })); } catch (e) { return jsonError(e); } }
export async function POST(req: NextRequest) { try { const b = await req.json(); return NextResponse.json(await getConvexClient().mutation(api.apiAdapters.upsertAllocRule, { monthId: b.monthId as any, id: b.id, groupCode: b.groupCode, groupName: b.groupName, name: b.name, paramKey: b.paramKey, paramValue: b.paramValue ?? null, defaultParam: b.defaultParam, specificValue: b.specificValue, description: b.description }), { status: 201 }); } catch (e) { return jsonError(e); } }
export async function DELETE(req: NextRequest) {
  try {
    const b = await req.json().catch(() => ({}));
    const params = new URL(req.url).searchParams;
    const monthId = b.monthId ?? params.get('monthId') ?? params.get('month');
    const id = b.id ?? b.paramKey ?? params.get('id') ?? params.get('paramKey');
    if (!monthId || !id) return NextResponse.json({ error: 'monthId và id/paramKey là bắt buộc' }, { status: 400 });
    return NextResponse.json(await getConvexClient().mutation(api.apiAdapters.deleteAllocRule, { monthId: monthId as any, id: String(id) }));
  } catch (e) { return jsonError(e); }
}