import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { api, getConvexClient, jsonError } from '@/lib/apiRouteHelpers';
export const runtime = 'nodejs';

export async function GET() {
  const header = ['employee_code', 'employee_name', 'department_code', 'group_code', 'group_code_end_date', 'workdays', ...Array.from({ length: 31 }, (_, i) => `Day ${i + 1}`), 'overtime_hours', 'late_minutes', 'phep_nam', 'ngay_nghi_thang_truoc'];
  const sample = ['NV001', 'Nguyễn Văn A', 'KD', 'FULL', '', 26, ...Array(31).fill(''), 0, 0, 0, ''];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([header, sample]);
  ws['!cols'] = header.map((_h, i) => ({ wch: i < 6 ? 18 : 5 }));
  XLSX.utils.book_append_sheet(wb, ws, 'cham_cong_template');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  return new NextResponse(buf, { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="mau_import_nhan_vien.xlsx"' } });
}

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get('file') as File | null;
    const monthId = form.get('monthId') as string | null;
    if (!file || !monthId) return NextResponse.json({ error: 'Thiếu file hoặc monthId' }, { status: 400 });
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const rows = XLSX.utils.sheet_to_json<Record<string, string | number | boolean>>(wb.Sheets[wb.SheetNames[0]], { defval: '' });
    const client = getConvexClient();
    const depts = await client.query(api.apiAdapters.listDepartments, { monthId: monthId as any });
    const deptByCode = new Map<string, string>();
    const deptByName = new Map<string, string>();
    for (const d of depts as any[]) {
      deptByCode.set(String(d.code ?? '').toUpperCase().trim(), d.id);
      deptByName.set(String(d.name ?? '').toUpperCase().trim(), d.id);
    }
    let inserted = 0, skipped = 0;
    const skippedCodes: string[] = [], errors: string[] = [];
    const unmappedDept: { code: string; name: string; deptCode: string }[] = [];
    for (const row of rows) {
      const code = String(row.employee_code ?? row.code ?? '').trim();
      const name = String(row.employee_name ?? row.name ?? '').trim();
      if (!code || !name) { skipped++; continue; }
      const rawDept = String(row.department_code ?? row.department_name ?? row['Mã PB'] ?? '').trim();
      const deptKey = rawDept.toUpperCase();
      const departmentId = deptByCode.get(deptKey) ?? deptByName.get(deptKey) ?? '';
      if (!departmentId) {
        unmappedDept.push({ code, name, deptCode: rawDept });
        skippedCodes.push(code);
        skipped++;
        continue;
      }
      try {
        await client.mutation(api.apiAdapters.upsertEmployee, {
          monthId: monthId as any,
          code,
          name,
          departmentId: departmentId as any,
          specialGroup: String(row.group_code ?? '').trim(),
          groupCodeEndDate: String(row.group_code_end_date ?? '').trim(),
          workdays: String(row.workdays ?? '').trim(),
          overtimeHours: String(row.overtime_hours ?? '').trim(),
          lateMinutes: String(row.late_minutes ?? '').trim(),
          phepNam: String(row.phep_nam ?? '').trim(),
          ngayNghiCuoiThangTruoc: String(row.ngay_nghi_thang_truoc ?? '').trim(),
          days: Array.from({ length: 31 }, (_, i) => String(row[`Day ${i + 1}`] ?? row[`day_${i + 1}`] ?? '').trim()),
        });
        inserted++;
      } catch (e) {
        errors.push(`${code}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    return NextResponse.json({ inserted, skipped, skippedCodes, errors, unmappedDept });
  } catch (e) { return jsonError(e); }
}
