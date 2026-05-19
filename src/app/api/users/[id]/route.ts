import { NextResponse } from 'next/server';
export const runtime = 'nodejs';
export async function PATCH() { return NextResponse.json({ ok: true, user: { username: process.env.ADMIN_USERNAME ?? 'admin', role: 'admin' } }); }
export async function PUT() { return NextResponse.json({ ok: true }); }
export async function DELETE() { return NextResponse.json({ ok: true }); }