import { NextResponse } from 'next/server';
export const runtime = 'nodejs';
export async function POST() { return NextResponse.json({ ok: true, log: ['Convex schema already supports employee fields'] }); }