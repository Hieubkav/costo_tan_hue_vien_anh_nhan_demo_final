import { NextResponse } from 'next/server';
export const runtime = 'nodejs';
export async function POST() { return NextResponse.json({ ok: true, linked: 0, notFound: [], totalChecked: 0 }); }