import { NextResponse } from 'next/server';
export const runtime = 'nodejs';
export async function GET() { return NextResponse.json({ data: [], page: 1, limit: 100, total: 0, totalPages: 1 }); }
export async function POST() { return NextResponse.json({ ok: true, step: 3, note: 'Manual edits are handled by edit-day/setEntryLock in Convex.' }); }