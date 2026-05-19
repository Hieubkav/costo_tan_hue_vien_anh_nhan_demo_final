import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function GET() {
  try { return NextResponse.json(await getConvexClient().query(api.apiAdapters.listUsers, {})); }
  catch (e) { return jsonError(e); }
}
export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    if (!b.username || !b.password) return NextResponse.json({ error: 'Thiếu thông tin' }, { status: 400 });
    return NextResponse.json(await getConvexClient().mutation(api.apiAdapters.createUser, {
      username: b.username,
      passwordHash: await bcrypt.hash(String(b.password), 10),
      role: b.role ?? 'admin',
      fullName: b.full_name ?? b.fullName ?? '',
      note: b.note ?? '',
    }), { status: 201 });
  } catch (e) { return jsonError(e); }
}