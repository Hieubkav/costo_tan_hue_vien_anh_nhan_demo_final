import { NextResponse } from 'next/server';
export const runtime = 'nodejs';
export async function POST() { return NextResponse.json({ ok: true, fixed: 0, note: 'UTF-8 source is normalized in Convex data.' }); }