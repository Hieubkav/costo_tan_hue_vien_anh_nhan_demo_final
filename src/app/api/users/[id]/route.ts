import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const b = await req.json();
    return NextResponse.json(await getConvexClient().mutation(api.apiAdapters.updateUser, {
      id: id as any,
      passwordHash: b.password ? await bcrypt.hash(String(b.password), 10) : undefined,
      role: b.role,
      fullName: b.full_name ?? b.fullName,
      note: b.note,
    }));
  } catch (e) { return jsonError(e); }
}
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) { return PATCH(req, ctx); }
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    return NextResponse.json(await getConvexClient().mutation(api.apiAdapters.deleteUser, { id: id as any }));
  } catch (e) { return jsonError(e); }
}