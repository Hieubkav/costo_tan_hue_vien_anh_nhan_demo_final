import { NextRequest, NextResponse } from 'next/server';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function GET() { try { return NextResponse.json(await getConvexClient().query(api.apiAdapters.listMonths, {})); } catch (e) { return jsonError(e); } }
export async function POST(req: NextRequest) { try { const b = await req.json(); const r = await getConvexClient().mutation(api.apiAdapters.createMonth, { label: b.label, month: b.month, fromDate: b.fromDate, toDate: b.toDate, note: b.note }); return NextResponse.json(r, { status: 201 }); } catch (e) { return jsonError(e, String(e).includes('tồn tại') ? 409 : 500); } }