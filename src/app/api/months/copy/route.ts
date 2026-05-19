import { NextRequest, NextResponse } from 'next/server';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function POST(req: NextRequest) { try { const b = await req.json(); return NextResponse.json(await getConvexClient().mutation(api.apiAdapters.copyMonth, { fromMonthId: b.fromMonthId as any, toMonthId: b.toMonthId as any })); } catch (e) { return jsonError(e); } }