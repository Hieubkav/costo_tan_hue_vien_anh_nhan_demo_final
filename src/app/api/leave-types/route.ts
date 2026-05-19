import { NextRequest, NextResponse } from 'next/server';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function GET() { try { return NextResponse.json(await getConvexClient().query(api.apiAdapters.listLeaveTypes, {})); } catch (e) { return jsonError(e); } }
export async function POST(req: NextRequest) { try { const b = await req.json(); return NextResponse.json(await getConvexClient().mutation(api.apiAdapters.upsertLeaveType, { code: b.code, name: b.name, description: b.description, paid: Boolean(b.paid), note: b.note }), { status: 201 }); } catch (e) { return jsonError(e); } }