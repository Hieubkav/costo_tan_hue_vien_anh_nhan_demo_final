import { NextRequest, NextResponse } from 'next/server';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function GET(req: NextRequest) { try { const monthId = new URL(req.url).searchParams.get('month'); return NextResponse.json(await getConvexClient().query(api.apiAdapters.listDepartments, { monthId: monthId as any || undefined })); } catch (e) { return jsonError(e); } }
export async function POST(req: NextRequest) { try { const b = await req.json(); return NextResponse.json(await getConvexClient().mutation(api.apiAdapters.upsertDepartment, { monthId: b.monthId as any || undefined, code: b.code, name: b.name, parentId: b.parentId || undefined, note: b.note }), { status: 201 }); } catch (e) { return jsonError(e); } }