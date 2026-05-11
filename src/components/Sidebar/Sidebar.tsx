'use client';
import styles from './Sidebar.module.css';
import { useApp } from '@/context/AppContext';
import { PageKey } from '@/types';
import {
  Bot,
  Building2,
  CalendarDays,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  Clock3,
  Download,
  FileSpreadsheet,
  Settings,
  Table2,
  Upload,
  UserRound,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';

interface NavItem {
  key: PageKey;
  icon: LucideIcon;
  label: string;
  badge?: string;
}

/* ── Quản lý chung ─────────────────────────────── */
const MODULE0: NavItem[] = [
  { key: 'config-month', icon: CalendarDays, label: 'Tháng Phân Bổ' },
];

/* ── Module I – Cấu hình ───────────────────────── */
const MODULE1: NavItem[] = [
  { key: 'departments',      icon: Building2, label: 'Phòng Ban' },
  { key: 'shifts',           icon: Clock3, label: 'Ca Làm Việc' },
  { key: 'leave-types',      icon: ClipboardList, label: 'Loại Nghỉ Phép' },
  { key: 'special-groups',   icon: UsersRound, label: 'Nhóm Đặc Thù' },
  { key: 'import-employees', icon: Upload, label: 'Import Nhân Viên' },
  { key: 'alloc-rules',      icon: Settings, label: 'Quy Tắc Phân Bổ' },
  { key: 'export-config',    icon: Download, label: 'Xuất Cấu Hình' },
];

/* ── Module II – Phân bổ chấm công ────────────── */
const MODULE2: NavItem[] = [
  { key: 'auto-alloc',        icon: Bot, label: 'Phân Bổ Tự Động' },
  { key: 'attendance-grid',   icon: Table2, label: 'Bảng Chấm Công', badge: 'Mới' },
  { key: 'export-attendance', icon: FileSpreadsheet, label: 'Xuất Báo Cáo' },
];

function NavList({ items, currentPage, navigate, collapsed }: {
  items: NavItem[];
  currentPage: string;
  navigate: (k: PageKey) => void;
  collapsed: boolean;
}) {
  return (
    <>
      {items.map(item => (
        <button
          key={item.key}
          className={`${styles.navItem} ${currentPage === item.key ? styles.active : ''}`}
          onClick={() => navigate(item.key)}
          title={collapsed ? item.label : undefined}
        >
          <span className={styles.navIcon}>
            <item.icon size={collapsed ? 22 : 20} strokeWidth={2} />
          </span>
          {!collapsed && <span className={styles.navLabel}>{item.label}</span>}
          {!collapsed && item.badge && (
            <span className={styles.badge}>{item.badge}</span>
          )}
        </button>
      ))}
    </>
  );
}

export default function Sidebar() {
  const { currentPage, setCurrentPage, sidebarCollapsed, toggleSidebar } = useApp();
  const navigate = (key: PageKey) => setCurrentPage(key);

  return (
    <aside className={`${styles.sidebar} ${sidebarCollapsed ? styles.collapsed : ''}`}>
      {/* Header */}
      <div className={styles.header}>
        <div className={styles.logo}>
          <div className={styles.logoIcon}>C</div>
          {!sidebarCollapsed && (
            <div className={styles.logoText}>
              <span className={styles.logoTitle}>COSTCO</span>
              <span className={styles.logoSub}>Quản Lý Chấm Công</span>
            </div>
          )}
        </div>
        <button className={styles.toggleBtn} onClick={toggleSidebar} title="Thu/Mở menu">
          {sidebarCollapsed ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
        </button>
      </div>

      {/* Nav */}
      <nav className={styles.nav}>

        {/* ── Quản lý chung ── */}
        <div className={styles.section}>
          {!sidebarCollapsed && (
            <div className={styles.sectionTitle}>QUẢN LÝ CHUNG</div>
          )}
          <NavList items={MODULE0} currentPage={currentPage} navigate={navigate} collapsed={sidebarCollapsed} />
        </div>

        <div className={styles.divider} />

        {/* ── Module I – Cấu hình ── */}
        <div className={styles.section}>
          {!sidebarCollapsed && (
            <div className={styles.sectionTitle}>MODULE I – CẤU HÌNH</div>
          )}
          <NavList items={MODULE1} currentPage={currentPage} navigate={navigate} collapsed={sidebarCollapsed} />
        </div>

        <div className={styles.divider} />

        {/* ── Module II – Phân bổ ── */}
        <div className={styles.section}>
          {!sidebarCollapsed && (
            <div className={styles.sectionTitle}>MODULE II – PHÂN BỔ CHẤM CÔNG</div>
          )}
          <NavList items={MODULE2} currentPage={currentPage} navigate={navigate} collapsed={sidebarCollapsed} />
        </div>

      </nav>

      {/* Footer */}
      <div className={styles.footer}>
        <div className={styles.userAvatar}>
          <UserRound size={18} />
        </div>
        {!sidebarCollapsed && (
          <div className={styles.userInfo}>
            <span className={styles.userName}>Admin HR</span>
            <span className={styles.userRole}>Quản trị viên</span>
          </div>
        )}
      </div>
    </aside>
  );
}
