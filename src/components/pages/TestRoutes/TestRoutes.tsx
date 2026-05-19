'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { ExternalLink } from 'lucide-react';
import { useQuery } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import { Id } from '../../../../convex/_generated/dataModel';

type RouteStatus = 'ready' | 'missing-data';
type Row = {
  module: string;
  label: string;
  pattern: string;
  href: string;
  note: string;
  status: RouteStatus;
};

type Month = { id: string; month: string; label?: string };
type BaseRecord = { id: string; code?: string; name?: string; label?: string };

function rowsOf(data: unknown): BaseRecord[] {
  return (Array.isArray(data)
    ? data
    : Array.isArray((data as { rows?: unknown[] } | null)?.rows)
      ? (data as { rows: unknown[] }).rows
      : []) as BaseRecord[];
}

function firstId(data: unknown): string | null {
  return rowsOf(data)[0]?.id ?? null;
}

function labelOf(data: unknown): string {
  const first = rowsOf(data)[0];
  return first?.label ?? first?.name ?? first?.code ?? first?.id ?? 'record đầu tiên';
}

function staticRow(module: string, label: string, href: string): Row {
  return { module, label, pattern: href, href, note: 'Route tĩnh', status: 'ready' };
}

function dynamicRow(module: string, label: string, pattern: string, id: string | null, note: string): Row {
  return {
    module,
    label,
    pattern,
    href: id ? pattern.replace('[id]', id) : pattern,
    note: id ? note : 'Chưa có dữ liệu thật để tạo URL mẫu',
    status: id ? 'ready' : 'missing-data',
  };
}

export default function TestRoutes() {
  const months = useQuery(api.apiAdapters.listMonths) as Month[] | undefined;
  const month = months?.[0] ?? null;
  const monthId = month?.id as Id<'months'> | undefined;
  const departments = useQuery(api.apiAdapters.listDepartments, monthId ? { monthId } : 'skip');
  const shifts = useQuery(api.apiAdapters.listShifts, monthId ? { monthId } : 'skip');
  const leaveTypes = useQuery(api.apiAdapters.listLeaveTypes, monthId ? { monthId } : 'skip');
  const specialGroups = useQuery(api.apiAdapters.listSpecialGroups, monthId ? { monthId } : 'skip');
  const employees = useQuery(api.apiAdapters.listEmployees, monthId ? { monthId, limit: 1 } : 'skip');
  const allocRules = useQuery(api.apiAdapters.listAllocRules, monthId ? { monthId } : 'skip');
  const loading = months === undefined || (Boolean(monthId) && [departments, shifts, leaveTypes, specialGroups, employees, allocRules].some(v => v === undefined));

  const rows = useMemo<Row[]>(() => {
    const monthNote = month ? `ID thật: ${month.id} (${month.label || month.month})` : 'Chưa có tháng thật';
    return [
      staticRow('Chung', 'Dashboard', '/dashboard'),
      staticRow('Chung', 'Tài khoản', '/users'),
      staticRow('Tháng', 'Danh sách tháng', '/months'),
      staticRow('Tháng', 'Tạo tháng', '/months/new'),
      dynamicRow('Tháng', 'Sửa tháng đầu tiên', '/months/[id]/edit', month?.id ?? null, monthNote),
      staticRow('Phòng ban', 'Danh sách phòng ban', '/departments'),
      staticRow('Phòng ban', 'Tạo phòng ban', '/departments/new'),
      dynamicRow('Phòng ban', 'Sửa phòng ban đầu tiên', '/departments/[id]/edit', firstId(departments), labelOf(departments)),
      staticRow('Ca làm', 'Danh sách ca', '/shifts'),
      staticRow('Ca làm', 'Tạo ca', '/shifts/new'),
      dynamicRow('Ca làm', 'Sửa ca đầu tiên', '/shifts/[id]/edit', firstId(shifts), labelOf(shifts)),
      staticRow('Loại nghỉ', 'Danh sách loại nghỉ', '/leave-types'),
      staticRow('Loại nghỉ', 'Tạo loại nghỉ', '/leave-types/new'),
      dynamicRow('Loại nghỉ', 'Sửa loại nghỉ đầu tiên', '/leave-types/[id]/edit', firstId(leaveTypes), labelOf(leaveTypes)),
      staticRow('Nhóm đặc thù', 'Danh sách nhóm', '/special-groups'),
      staticRow('Nhóm đặc thù', 'Tạo nhóm', '/special-groups/new'),
      dynamicRow('Nhóm đặc thù', 'Sửa nhóm đầu tiên', '/special-groups/[id]/edit', firstId(specialGroups), labelOf(specialGroups)),
      staticRow('Nhân viên', 'Danh sách nhân viên', '/employees'),
      staticRow('Nhân viên', 'Tạo nhân viên', '/employees/new'),
      dynamicRow('Nhân viên', 'Sửa nhân viên đầu tiên', '/employees/[id]/edit', firstId(employees), labelOf(employees)),
      staticRow('Quy tắc', 'Danh sách quy tắc', '/alloc-rules'),
      staticRow('Quy tắc', 'Tạo quy tắc', '/alloc-rules/new'),
      dynamicRow('Quy tắc', 'Sửa quy tắc đầu tiên', '/alloc-rules/[id]/edit', firstId(allocRules), labelOf(allocRules)),
      staticRow('Phân bổ', 'Phân bổ tự động', '/auto-alloc'),
      staticRow('Chấm công', 'Bảng chấm công', '/attendance'),
      staticRow('Xuất file', 'Xuất cấu hình', '/exports/config'),
      staticRow('Xuất file', 'Xuất báo cáo chấm công', '/exports/attendance'),
      staticRow('Test', 'Danh sách toàn bộ route', '/test'),
    ];
  }, [allocRules, departments, employees, leaveTypes, month, shifts, specialGroups]);

  return (
    <div style={{ padding: 24 }}>
      <h1 style={{ margin: '0 0 8px', fontSize: 28 }}>Test Routes</h1>
      <p style={{ margin: '0 0 20px', color: '#64748b' }}>
        {loading ? 'Đang đồng bộ realtime từ Convex…' : `Đã liệt kê ${rows.length} route.`}
      </p>
      <div style={{ overflowX: 'auto', border: '1px solid #e5e7eb', borderRadius: 12 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff' }}>
          <thead>
            <tr style={{ background: '#f8fafc' }}>
              {['Module', 'Route', 'Pattern', 'URL test', 'Mở tab mới', 'Nguồn dữ liệu'].map(header => (
                <th key={header} style={{ padding: 12, textAlign: 'left', fontSize: 13, color: '#475569', borderBottom: '1px solid #e5e7eb' }}>{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={`${row.module}-${row.pattern}`} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: 12, fontWeight: 600 }}>{row.module}</td>
                <td style={{ padding: 12 }}>{row.label}</td>
                <td style={{ padding: 12, fontFamily: 'monospace', color: '#475569' }}>{row.pattern}</td>
                <td style={{ padding: 12 }}>
                  {row.status === 'ready' ? <Link href={row.href}>{row.href}</Link> : <span style={{ color: '#dc2626' }}>{row.href}</span>}
                </td>
                <td style={{ padding: 12 }}>
                  {row.status === 'ready' ? (
                    <a
                      href={row.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        padding: '6px 10px',
                        borderRadius: 8,
                        background: '#2563eb',
                        color: '#fff',
                        fontSize: 13,
                        fontWeight: 600,
                        textDecoration: 'none',
                      }}
                    >
                      <ExternalLink size={16} strokeWidth={2.2} />
                    </a>
                  ) : (
                    <span style={{ color: '#94a3b8' }}>Không có dữ liệu</span>
                  )}
                </td>
                <td style={{ padding: 12, color: row.status === 'ready' ? '#64748b' : '#dc2626' }}>{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
