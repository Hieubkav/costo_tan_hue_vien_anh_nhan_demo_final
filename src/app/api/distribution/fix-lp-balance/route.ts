import { NextRequest, NextResponse } from 'next/server';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function POST(req: NextRequest) { try { const b = await req.json(); if (!b.departmentId) return NextResponse.json({ ok: true, processed: 0, fixed: 0, note: 'departmentId required' }); return NextResponse.json(await getConvexClient().mutation(api.attendance.fixRestBalanceBatch, { monthId: b.monthId as any, departmentId: b.departmentId as any, limit: 500 })); } catch (e) { return jsonError(e); } }