import { NextRequest, NextResponse } from 'next/server';
import { getIronSession } from 'iron-session';
import bcrypt from 'bcryptjs';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
import { sessionOptions, type SessionData } from '@/lib/session';
export const runtime = 'nodejs';
export async function POST(req: NextRequest) {
  try {
    const b = await req.json().catch(() => ({}));
    const username = String(b.username ?? '');
    const password = String(b.password ?? '');
    if (!username || !password) return NextResponse.json({ error: 'Thiếu thông tin' }, { status: 400 });
    const client = getConvexClient();
    if (username === 'admin') {
      await client.mutation(api.apiAdapters.ensureDefaultUser, {
        username: 'admin',
        passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD ?? 'admin123', 10),
      });
    }
    const user = await client.query(api.apiAdapters.getUserForLogin, { username });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return NextResponse.json({ error: 'Sai tên đăng nhập hoặc mật khẩu' }, { status: 401 });
    }
    const res = NextResponse.json({ ok: true, user: { username: user.username, role: user.role } });
    const session = await getIronSession<SessionData>(req, res, sessionOptions);
    session.user = { id: user.id, username: user.username, role: user.role };
    await session.save();
    return res;
  } catch (e) {
    return jsonError(e);
  }
}