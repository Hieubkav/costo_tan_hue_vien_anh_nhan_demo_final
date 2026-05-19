import { NextRequest, NextResponse } from 'next/server';
export const runtime = 'nodejs';
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}));
  const username = String(b.username ?? '');
  const password = String(b.password ?? '');
  const expectedUser = process.env.ADMIN_USERNAME ?? 'admin';
  const expectedPass = process.env.ADMIN_PASSWORD ?? 'admin123';
  if (username !== expectedUser || password !== expectedPass) {
    return NextResponse.json({ error: 'Sai tên đăng nhập hoặc mật khẩu' }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true, user: { username, role: 'admin' } });
  res.cookies.set('costco_session', 'local-admin', { httpOnly: true, sameSite: 'lax', path: '/' });
  return res;
}