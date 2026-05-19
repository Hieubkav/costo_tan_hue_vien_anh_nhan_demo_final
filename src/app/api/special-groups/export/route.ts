import { NextRequest } from 'next/server';
import * as XLSX from 'xlsx';
import { api, getConvexClient } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';
export async function GET(req: NextRequest) { const url = new URL(req.url); const monthId = url.searchParams.get('month') || ''; const wb = XLSX.utils.book_new(); const rows = await getConvexClient().query(api.apiAdapters.listSpecialGroups, { monthId: monthId as any || undefined }); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'NhomDacThu'); const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }); return new Response(buf, { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="special-groups.xlsx"' } }); }