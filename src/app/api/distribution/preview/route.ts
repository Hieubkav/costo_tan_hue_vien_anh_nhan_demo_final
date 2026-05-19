import { NextRequest, NextResponse } from 'next/server';
import { api, getConvexClient, jsonError, paged } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function GET(req: NextRequest) { try { const monthId = new URL(req.url).searchParams.get('month'); if (!monthId) return NextResponse.json([]); const r = await getConvexClient().query(api.apiAdapters.getDistributionStep, { monthId: monthId as any, step: 7, offset: 0, limit: 100 }); return NextResponse.json(paged(r.data, r.total, 1, 100)); } catch (e) { return jsonError(e); } }