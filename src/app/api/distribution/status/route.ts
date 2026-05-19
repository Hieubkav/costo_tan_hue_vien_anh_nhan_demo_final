import { NextRequest, NextResponse } from 'next/server';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function GET(req: NextRequest) { try { const monthId = new URL(req.url).searchParams.get('month'); if (!monthId) return NextResponse.json({ error: 'Thiếu month' }, { status: 400 }); return NextResponse.json(await getConvexClient().query(api.apiAdapters.getDistributionStatus, { monthId: monthId as any })); } catch (e) { return jsonError(e); } }