import { NextRequest, NextResponse } from 'next/server';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function GET() { try { return NextResponse.json(await getConvexClient().query(api.apiAdapters.listSpecialGroups, {})); } catch (e) { return jsonError(e); } }
export async function POST(req: NextRequest) { try { const b = await req.json(); return NextResponse.json(await getConvexClient().mutation(api.apiAdapters.upsertSpecialGroup, { code: b.code, name: b.name, workHours: Number(b.workHours ?? b.maxHoursPerDay ?? 8), note: b.note }), { status: 201 }); } catch (e) { return jsonError(e); } }