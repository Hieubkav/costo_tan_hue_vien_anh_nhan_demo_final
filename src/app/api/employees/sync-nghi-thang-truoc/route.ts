import { NextResponse } from 'next/server';
export const runtime = 'nodejs';
export async function POST() { return NextResponse.json({ ok: true, synced: 0 }); }
export async function GET() { return NextResponse.json({ ok: true, template: true }); }
