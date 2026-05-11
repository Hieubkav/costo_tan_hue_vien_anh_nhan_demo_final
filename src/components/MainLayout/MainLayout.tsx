'use client';
import styles from './MainLayout.module.css';
import Sidebar from '@/components/Sidebar/Sidebar';
import Topbar from '@/components/Topbar/Topbar';
import { useApp } from '@/context/AppContext';

import Dashboard from '@/components/pages/Dashboard/Dashboard';
import Departments from '@/components/pages/Departments/Departments';
import Shifts from '@/components/pages/Shifts/Shifts';
import LeaveTypes from '@/components/pages/LeaveTypes/LeaveTypes';
import SpecialGroups from '@/components/pages/SpecialGroups/SpecialGroups';
import AllocRules from '@/components/pages/AllocRules/AllocRules';
import AttendanceGrid from '@/components/pages/AttendanceGrid/AttendanceGrid';
import PlaceholderPage from '@/components/pages/PlaceholderPage/PlaceholderPage';
import ConfigMonth from '@/components/pages/ConfigMonth/ConfigMonth';
import ImportEmployees from '@/components/pages/ImportEmployees/ImportEmployees';
import AutoAlloc from '@/components/pages/AutoAlloc/AutoAlloc';
import { Download, FileSpreadsheet } from 'lucide-react';

function renderPage(page: string) {
  switch (page) {
    case 'dashboard':        return <Dashboard />;
    case 'config-month':     return <ConfigMonth />;
    case 'departments':      return <Departments />;
    case 'shifts':           return <Shifts />;
    case 'leave-types':      return <LeaveTypes />;
    case 'special-groups':   return <SpecialGroups />;
    case 'alloc-rules':      return <AllocRules />;
    case 'attendance-grid':  return <AttendanceGrid />;
    case 'import-employees': return <ImportEmployees />;
    case 'export-config':
      return <PlaceholderPage title="Xuất Cấu Hình" icon={Download} description="Xuất toàn bộ cấu hình tháng ra file để lưu trữ hoặc chia sẻ." />;
    case 'auto-alloc':      return <AutoAlloc />;
    case 'export-attendance':
      return <PlaceholderPage title="Xuất Báo Cáo" icon={FileSpreadsheet} description="Xuất bảng chấm công dạng Excel theo phòng ban hoặc toàn công ty." />;
    default:
      return <Dashboard />;
  }
}

export default function MainLayout() {
  const { currentPage, sidebarCollapsed } = useApp();

  return (
    <div className={styles.layout}>
      <Sidebar />
      <div className={`${styles.content} ${sidebarCollapsed ? styles.contentExpanded : ''}`}>
        <Topbar />
        <main className={styles.main} key={currentPage}>
          {renderPage(currentPage)}
        </main>
      </div>
    </div>
  );
}
