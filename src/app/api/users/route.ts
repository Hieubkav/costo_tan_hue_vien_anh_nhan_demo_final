import { NextResponse } from 'next/server';
export const runtime = 'nodejs';
export async function GET() { return NextResponse.json([{ id: 'local-admin', username: 'admin', role: 'admin', fullName: 'Administrator', active: true }]); }
export async function POST() { return NextResponse.json({ ok: true, id: 'local-admin' }, { status: 201 }); }