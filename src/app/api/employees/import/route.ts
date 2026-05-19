import { NextResponse } from 'next/server';
export const runtime = 'nodejs';
export async function POST() { return NextResponse.json({ inserted: 0, skipped: 0, skippedCodes: [], errors: ['Import Excel trực tiếp cần mapping sheet theo template; hãy dùng bulk API hoặc Convex importBatch.'], unmappedDept: [] }); }
export async function GET() { return NextResponse.json({ ok: true, template: true }); }
