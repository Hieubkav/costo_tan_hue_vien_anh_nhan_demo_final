'use client';
import { useState, useCallback, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import s from '@/styles/table.module.css';
import { IconEdit, IconDelete, IconSearch, IconClearX, IconPlus, IconRefresh, IconToggle } from '@/lib/icons';
import { useApp } from '@/context/AppContext';
import { CheckCircle2, Edit3, Plus, Save, Trash2 } from 'lucide-react';

/* ── Types ─────────────────────────────────── */
interface AllocRule {
  id: string;
  groupCode: string;
  groupName: string;
  name: string;
  paramKey: string;
  paramValue: number | null;
  defaultParam: string;
  specificValue: string;
  active: boolean;
}

type Filters = { groupCode: string; groupName: string; name: string; paramKey: string; defaultParam: string; specificValue: string };
const BLANK_FILTER: Filters = { groupCode: '', groupName: '', name: '', paramKey: '', defaultParam: '', specificValue: '' };
const BLANK_FORM = { groupCode: '', groupName: '', name: '', defaultParam: '', specificValue: '' };
type RouteMode = 'list' | 'create' | 'edit';

/* ── 4 nhóm quy tắc chuẩn ─────────────────── */
const PRESET_GROUPS = [
  { code: 'WORK_RULE',            name: 'Quy tắc làm việc'   },
  { code: 'SHIFT_BALANCING_RULE', name: 'Quy tắc phân bổ ca' },
  { code: 'OT_RULE',              name: 'Quy tắc tăng ca'    },
  { code: 'ATTENDANCE_RULE',      name: 'Quy tắc chấm công'  },
];

const GROUP_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  WORK_RULE:            { bg: '#eff6ff', text: '#2563eb', border: '#bfdbfe' },
  SHIFT_BALANCING_RULE: { bg: '#f5f3ff', text: '#7c3aed', border: '#ddd6fe' },
  OT_RULE:              { bg: '#fffbeb', text: '#d97706', border: '#fde68a' },
  ATTENDANCE_RULE:      { bg: '#f0fdf4', text: '#16a34a', border: '#bbf7d0' },
};

function GroupBadge({ code }: { code: string }) {
  const c = GROUP_COLORS[code] ?? { bg: '#f3f4f6', text: '#6b7280', border: '#e5e7eb' };
  return (
    <span style={{
      display: 'inline-block', padding: '2px 8px', borderRadius: 5,
      fontSize: 11, fontWeight: 700, fontFamily: 'monospace',
      background: c.bg, color: c.text, border: `1px solid ${c.border}`,
    }}>
      {code}
    </span>
  );
}

function ColFilter({ value, placeholder, onChange }: { value: string; placeholder: string; onChange: (v: string) => void }) {
  return (
    <div className={s.colFilter}>
      <span className={s.colFilterIcon}><IconSearch /></span>
      <input className={s.colFilterInput} value={value} placeholder={placeholder}
        onChange={e => onChange(e.target.value)} />
      {value && <button className={s.colFilterClear} onClick={() => onChange('')} type="button"><IconClearX /></button>}
    </div>
  );
}

/* ── Main component ─────────────────────────── */
export default function AllocRules({ routeMode = 'list', routeId }: { routeMode?: RouteMode; routeId?: string }) {
  const router = useRouter();
  const { activeMonthId } = useApp();
  const [rows, setRows]     = useState<AllocRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);
  const [col, setCol]         = useState<Filters>(BLANK_FILTER);
  const setF = (k: keyof Filters) => (v: string) => setCol(p => ({ ...p, [k]: v }));
  const hasFilter = Object.values(col).some(v => v !== '');

  /* Form */
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId]     = useState<string | null>(null);
  const [form, setForm]         = useState(BLANK_FORM);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  /* ── Fetch ──────────────────────────────── */
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetch(`/api/alloc-rules?month=${activeMonthId}`).then(r => r.json());
      setRows(Array.isArray(data) ? data : []);
    } finally { setLoading(false); }
  }, [activeMonthId]);
  useEffect(() => { void load(); }, [load]);

  /* ── Filter ──────────────────────────────── */
  const filtered = useMemo(() => rows.filter(r =>
    (!col.groupCode    || r.groupCode.toLowerCase().includes(col.groupCode.toLowerCase())) &&
    (!col.groupName    || r.groupName.toLowerCase().includes(col.groupName.toLowerCase())) &&
    (!col.name         || r.name.toLowerCase().includes(col.name.toLowerCase())) &&
    (!col.paramKey     || (r.paramKey ?? '').toLowerCase().includes(col.paramKey.toLowerCase())) &&
    (!col.defaultParam || r.defaultParam.toLowerCase().includes(col.defaultParam.toLowerCase())) &&
    (!col.specificValue|| r.specificValue.toLowerCase().includes(col.specificValue.toLowerCase()))
  ), [rows, col]);

  /* ── Form helpers ────────────────────────── */
  const openCreate = (groupCode = '', groupName = '') => {
    if (!groupCode && !groupName) {
      router.push('/alloc-rules/new');
      return;
    }
    setForm({ ...BLANK_FORM, groupCode, groupName });
    setEditId(null); setShowForm(true);
  };
  const fillForm = (r: AllocRule) => {
    setForm({
      groupCode: r.groupCode, groupName: r.groupName,
      name: r.name, defaultParam: r.defaultParam,
      specificValue: r.specificValue ?? '',
    });
    setEditId(r.id); setShowForm(true);
  };
  const openEdit = (r: AllocRule) => router.push(`/alloc-rules/${r.id}/edit`);
  const closeForm = () => {
    setShowForm(false); setEditId(null); setForm(BLANK_FORM);
    if (routeMode !== 'list') router.push('/alloc-rules');
  };

  useEffect(() => {
    if (routeMode === 'create') {
      setForm(BLANK_FORM); setEditId(null); setShowForm(true);
      return;
    }
    if (routeMode === 'edit' && routeId) {
      const row = rows.find(r => r.id === routeId);
      if (row) fillForm(row);
      return;
    }
    setShowForm(false); setEditId(null); setForm(BLANK_FORM);
  }, [routeMode, routeId, rows]);

  const handleGroupSelect = (code: string) => {
    const preset = PRESET_GROUPS.find(g => g.code === code);
    setForm(f => ({ ...f, groupCode: code, groupName: preset?.name ?? f.groupName }));
  };

  /* ── Submit ──────────────────────────────── */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      if (editId) {
        await fetch(`/api/alloc-rules/${editId}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        });
      } else {
        const res = await fetch('/api/alloc-rules', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: `ar_${Date.now()}`, ...form,
            monthId: activeMonthId,
            createdAt: new Date().toISOString().slice(0, 10),
          }),
        });
        if (!res.ok) throw new Error((await res.json()).error);
      }
      await load(); closeForm();
    } catch (err) { alert('Lỗi: ' + (err instanceof Error ? err.message : String(err))); }
    finally { setSaving(false); }
  };

  const toggleActive = async (id: string) => { await fetch(`/api/alloc-rules/${id}`, { method: 'PATCH' }); void load(); };
  const doDelete = async () => {
    if (!deleteId) return; setSaving(true);
    await fetch(`/api/alloc-rules/${deleteId}`, { method: 'DELETE' });
    await load(); setSaving(false); setDeleteId(null);
  };

  /* ── Render ─────────────────────────────── */
  return (
    <div className={s.page}>
      {/* Action bar */}
      <div className={s.actionBar}>
        <div className={s.actionBarLeft}>
          <span style={{ fontSize: 12, color: 'var(--gray-500)', fontWeight: 500 }}>
            {rows.length} quy tắc
          </span>
          {hasFilter && (
            <button className={s.btnClearAll} onClick={() => setCol(BLANK_FILTER)}>
              ✕ Xóa bộ lọc ({filtered.length}/{rows.length})
            </button>
          )}
        </div>
        <div className={s.actionBarRight}>
          <button className={`${s.btnAction} ${s.btnActionPrimary}`} onClick={() => openCreate()} disabled={loading}>
            <IconPlus /><span>Thêm Mới</span>
          </button>
          <div className={s.dividerV} />
          <button className={s.btnAction} onClick={load} disabled={loading}>
            <span className={loading ? s.spinning : ''}><IconRefresh /></span>
          </button>
        </div>
      </div>

      {/* ── Form Modal ── */}
      {showForm && (
        <div className={routeMode === 'list' ? s.formOverlay : s.formPage} onClick={e => routeMode === 'list' && e.target === e.currentTarget && closeForm()}>
          <div className={`${s.formModal} ${routeMode === 'list' ? '' : s.formPageModal}`}>
            <div className={s.formHeader}>
              <h2 className={s.formTitle}>{editId ? <Edit3 size={18} /> : <Plus size={18} />}{editId ? 'Sửa quy tắc' : 'Thêm quy tắc'}</h2>
              <button className={s.formClose} onClick={closeForm}>✕</button>
            </div>
            <form onSubmit={handleSubmit} className={s.form}>
              {/* Nhóm */}
              <div className={s.field}>
                <label className={s.label}>Nhóm quy tắc <span className={s.required}>*</span></label>
                <select className={s.select} value={form.groupCode}
                  onChange={e => handleGroupSelect(e.target.value)} required>
                  <option value="">-- Chọn nhóm --</option>
                  {PRESET_GROUPS.map(g => (
                    <option key={g.code} value={g.code}>{g.name}</option>
                  ))}
                </select>
              </div>

              {/* Tên quy tắc */}
              <div className={s.field}>
                <label className={s.label}>Tên quy tắc <span className={s.required}>*</span></label>
                <input className={s.input} value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="VD: Giới hạn ngày làm liên tục" required />
              </div>

              {/* Giá trị + Ghi chú */}
              <div className={s.row2}>
                <div className={s.field}>
                  <label className={s.label}>Giá trị mặc định</label>
                  <input className={s.input} value={form.defaultParam}
                    onChange={e => setForm(f => ({ ...f, defaultParam: e.target.value }))}
                    placeholder="VD: 6 ngày" />
                </div>
                <div className={s.field} />
              </div>

              {/* Ghi chú – full width */}
              <div className={s.field}>
                <label className={s.label}>Ghi chú</label>
                <textarea className={s.textarea} rows={3} value={form.specificValue}
                  onChange={e => setForm(f => ({ ...f, specificValue: e.target.value }))}
                  placeholder="Ghi chú tự do…" />
              </div>

              <div className={s.formActions}>
                <button type="submit" className={s.btnPrimary} disabled={saving}>
                  {saving ? 'Đang lưu…' : editId ? <><Save size={16} /> Lưu</> : <><CheckCircle2 size={16} /> Thêm</>}
                </button>
                <button type="button" className={s.btnSecondary} onClick={closeForm}>Hủy</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Confirm Delete ── */}
      {deleteId && (
        <div className={s.formOverlay}>
          <div className={s.confirmModal}>
            <div className={s.confirmIcon}><Trash2 size={26} /></div>
            <h3 className={s.confirmTitle}>Xác nhận xóa</h3>
            <p className={s.confirmDesc}>Xóa quy tắc <strong>{rows.find(r => r.id === deleteId)?.name}</strong>?</p>
            <div className={s.confirmActions}>
              <button className={s.btnDanger} onClick={doDelete} disabled={saving}><Trash2 size={16} /> Xóa</button>
              <button className={s.btnSecondary} onClick={() => setDeleteId(null)}>Hủy</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Table ── */}
      <div className={s.tableCard}>
        {loading ? (
          <div className={s.loadingState}><span className={s.spinner} /><span>Đang tải…</span></div>
        ) : (
          <table className={s.table}>
            <thead>
              <tr className={s.headRow}>
                <th className={s.thStt}>#</th>
                <th style={{ minWidth: 180 }}>MÃ NHÓM</th>
                <th style={{ minWidth: 160 }}>TÊN NHÓM</th>
                <th style={{ minWidth: 200 }}>QUY TẮC</th>
                <th style={{ minWidth: 160 }}>MÃ QUY TẮC</th>
                <th style={{ minWidth: 140 }}>GIÁ TRỊ MẶC ĐỊNH</th>
                <th style={{ minWidth: 220 }}>GHI CHÚ</th>
                <th className={s.thStatus}>TRẠNG THÁI</th>
                <th className={s.thAction}>THAO TÁC</th>
              </tr>
              <tr className={s.filterRow}>
                <th />
                <th><ColFilter value={col.groupCode} placeholder="Mã nhóm…" onChange={setF('groupCode')} /></th>
                <th><ColFilter value={col.groupName} placeholder="Tên nhóm…" onChange={setF('groupName')} /></th>
                <th><ColFilter value={col.name} placeholder="Quy tắc…" onChange={setF('name')} /></th>
                <th><ColFilter value={col.paramKey} placeholder="Mã…" onChange={setF('paramKey')} /></th>
                <th><ColFilter value={col.defaultParam} placeholder="Giá trị…" onChange={setF('defaultParam')} /></th>
                <th><ColFilter value={col.specificValue} placeholder="Ghi chú…" onChange={setF('specificValue')} /></th>
                <th /><th />
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={8} className={s.noResult}>
                  Không có kết quả.
                  {hasFilter && <button className={s.linkBtn} onClick={() => setCol(BLANK_FILTER)}> Xóa bộ lọc</button>}
                </td></tr>
              ) : filtered.map((r, i) => (
                <tr key={r.id} style={{ opacity: r.active ? 1 : 0.5 }}>
                  <td className={s.tdStt}>{i + 1}</td>
                  <td><GroupBadge code={r.groupCode} /></td>
                  <td style={{ fontWeight: 500, color: 'var(--gray-700)', fontSize: 13 }}>{r.groupName}</td>
                  <td>
                    <div style={{ fontWeight: 600, color: 'var(--gray-800)', fontSize: 13 }}>{r.name}</div>
                  </td>
                  <td>
                    {r.paramKey ? (
                      <span style={{
                        display: 'inline-block', background: '#f8fafc', color: '#334155',
                        border: '1px solid #e2e8f0', borderRadius: 4,
                        padding: '2px 7px', fontSize: 11, fontWeight: 700,
                        fontFamily: 'monospace', letterSpacing: '0.02em',
                      }}>
                        {r.paramKey}
                      </span>
                    ) : <span style={{ color: 'var(--gray-300)', fontSize: 12 }}>—</span>}
                  </td>
                  <td>
                    <span style={{
                      display: 'inline-block', background: '#f0fdf4', color: '#15803d',
                      border: '1px solid #bbf7d0', borderRadius: 5,
                      padding: '2px 8px', fontSize: 12, fontWeight: 600,
                    }}>
                      {r.defaultParam || '—'}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontSize: 13, color: 'var(--gray-500)' }}>
                      {r.specificValue || <span className={s.noNote}>—</span>}
                    </span>
                  </td>
                  <td className={s.tdCenter}>
                    <span className={r.active ? s.badgeActive : s.badgeInactive}>
                      {r.active ? '● Áp dụng' : '● Tắt'}
                    </span>
                  </td>
                  <td>
                    <div className={s.actions}>
                      <button className={s.btnIconEdit} onClick={() => openEdit(r)} title="Sửa"><IconEdit /></button>
                      <button className={s.btnIconToggle} onClick={() => toggleActive(r.id)}
                        title={r.active ? 'Tắt' : 'Bật'}><IconToggle /></button>
                      <button className={s.btnIconDelete} onClick={() => setDeleteId(r.id)} title="Xóa"><IconDelete /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
