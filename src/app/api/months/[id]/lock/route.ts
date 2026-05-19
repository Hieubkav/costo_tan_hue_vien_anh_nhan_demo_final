import { NextRequest, NextResponse } from 'next/server';
import { api, getConvexClient, idFromParams, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) { try { const id = await idFromParams(params); const b = await req.json(); return NextResponse.json(await getConvexClient().mutation(api.apiAdapters.toggleMonthLock, { id: id as any, locked: Boolean(b.locked) })); } catch (e) { return jsonError(e); } }