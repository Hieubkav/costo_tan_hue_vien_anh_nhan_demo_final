import { NextRequest, NextResponse } from 'next/server';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function POST(req: NextRequest) { try { const { monthId } = await req.json(); return NextResponse.json(await getConvexClient().mutation(api.apiAdapters.clearDistribution, { monthId: monthId as any })); } catch (e) { return jsonError(e); } }