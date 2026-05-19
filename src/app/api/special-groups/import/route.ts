import { NextResponse } from 'next/server';
export const runtime = 'nodejs';
export async function POST() { return NextResponse.json({ inserted: 0, skipped: 0, skippedCodes: [], errors: [], unmappedDept: [], note: 'Convex import endpoint placeholder; use employee Excel import flow for data rows.' }); }
export async function GET() { return NextResponse.json({ ok: true, template: true }); }
