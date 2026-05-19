import { NextRequest, NextResponse } from 'next/server';
export const runtime = 'nodejs';
export async function GET(req: NextRequest) { const hasSession = Boolean(req.cookies.get('costco_session')); return NextResponse.json({ authenticated: hasSession, user: hasSession ? { username: 'admin', role: 'admin' } : null }); }