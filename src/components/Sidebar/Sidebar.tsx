'use client';
import { useMemo, useState } from 'react';
import styles from './Sidebar.module.css';
import { useApp } from '@/context/AppContext';
import { PageKey } from '@/types';
import {
  Bot,
  Building2,
  CalendarDays,
  ChevronRight,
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

interface NavGroup {
  id: string;
  title: string;
  icon: LucideIcon;
  items: NavItem[];
}

/* ── Quản lý chung ─────────────────────────────── */
const MODULE0: NavItem[] = [
  { key: 'dashboard', icon: Table2, label: 'Tổng Quan' },
  { key: 'config-month', icon: CalendarDays, label: 'Tháng Phân Bổ' },
  { key: 'user-management', icon: UserRound, label: 'Tài Khoản' },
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

const GROUPS: NavGroup[] = [
  { id: 'general', title: 'Quản lý chung', icon: Table2, items: MODULE0 },
  { id: 'config', title: 'Module I – Cấu hình', icon: Settings, items: MODULE1 },
  { id: 'distribution', title: 'Module II – Phân bổ chấm công', icon: Bot, items: MODULE2 },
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
          className={`${styles.subItem} ${currentPage === item.key ? styles.subActive : ''}`}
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

function NavGroupItem({ group, currentPage, navigate, collapsed, onCollapsedOpen }: {
  group: NavGroup;
  currentPage: PageKey;
  navigate: (k: PageKey) => void;
  collapsed: boolean;
  onCollapsedOpen: () => void;
}) {
  const active = group.items.some(item => item.key === currentPage);
  const [manualOpen, setManualOpen] = useState(false);
  const isOpen = !collapsed && (manualOpen || active);
  const GroupIcon = group.icon;

  const handleToggle = () => {
    if (collapsed) {
      onCollapsedOpen();
      setManualOpen(true);
      return;
    }
    setManualOpen(prev => !prev);
  };

  return (
    <div className={styles.group}>
      <button
        className={`${styles.navItem} ${active ? styles.active : ''}`}
        onClick={handleToggle}
        title={collapsed ? group.title : undefined}
        aria-expanded={isOpen}
      >
        <span className={styles.navIcon}>
          <GroupIcon size={collapsed ? 22 : 20} strokeWidth={2} />
        </span>
        {!collapsed && <span className={styles.navLabel}>{group.title}</span>}
        {!collapsed && (
          <ChevronRight size={16} className={`${styles.chevron} ${isOpen ? styles.chevronOpen : ''}`} />
        )}
      </button>

      <div className={`${styles.subMenu} ${isOpen ? styles.subMenuOpen : ''}`}>
        <div className={styles.subMenuInner}>
          <NavList items={group.items} currentPage={currentPage} navigate={navigate} collapsed={collapsed} />
        </div>
      </div>
    </div>
  );
}

export default function Sidebar() {
  const { currentPage, setCurrentPage, sidebarCollapsed, toggleSidebar } = useApp();
  const navigate = (key: PageKey) => setCurrentPage(key);
  const activeGroupTitle = useMemo(
    () => GROUPS.find(group => group.items.some(item => item.key === currentPage))?.title,
    [currentPage],
  );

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
        {!sidebarCollapsed && <div className={styles.sectionTitle}>Điều hướng</div>}
        <div className={styles.section}>
          {GROUPS.map(group => (
            <NavGroupItem
              key={group.id}
              group={group}
              currentPage={currentPage}
              navigate={navigate}
              collapsed={sidebarCollapsed}
              onCollapsedOpen={toggleSidebar}
            />
          ))}
        </div>
        {!sidebarCollapsed && activeGroupTitle && (
          <div className={styles.activeHint}>Đang ở: {activeGroupTitle}</div>
        )}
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
